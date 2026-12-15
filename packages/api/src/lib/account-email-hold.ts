import { APIError, isAPIError } from 'better-auth/api'
import {
  supportsIdTokenSignIn,
  verifyProviderIdToken,
} from 'better-auth/oauth2'
import { and, eq, like, sql } from 'drizzle-orm'
import { db } from '../db'
import { account, user, verification } from '../db/schema'
import {
  EMAIL_ALREADY_ASSOCIATED,
  EMAIL_ALREADY_ASSOCIATED_CODE,
  UNVERIFIED_EMAIL_HOLDER_DOMAIN,
  emailIsUnverifiedHolderAddress,
  encodeHeldEmail,
  identityFromVerifiedJwt,
  isEmailVerifiedClaim,
  socialIdTokenFromBody,
  unverifiedEmailHoldPrefixPattern,
  unverifiedEmailPlaceholder,
} from './account-email'
import { CREDENTIAL_PROVIDER_ID } from './account-linking'
import type { EmailHold } from './account-email'

// A client-supplied Apple email can occupy an address nobody has verified.
// Moving that hold to a unique placeholder lets a later verified claimant
// (Google, or Apple with a verified token email) take the address instead of
// being refused — without joining the two users.
type EmailHoldStore = Pick<typeof db, 'query' | 'update' | 'delete'>

type VerifyIdTokenArgs = Parameters<typeof verifyProviderIdToken>

// Verification goes through better-auth's own id_token verifier, the same one
// /sign-in/social runs, so a hold is released only for a token sign-in accepts.
export type SocialProviderVerify = VerifyIdTokenArgs[0] & {
  getUserInfo?: (token: { idToken: string }) => Promise<{
    user?: { email?: string | null; emailVerified?: boolean | string }
  } | null>
}

export type ReleasedEmailHold = {
  email: string
  userId: string
}

export const RELEASED_EMAIL_HOLD = Symbol.for(
  'coffee-companion.released-email-hold',
)

// better-auth 1.6.26 /sign-in/social writes this cookie (optionally
// `__Secure-` prefixed) and returns the session token in the JSON body.
const SESSION_TOKEN_COOKIE = 'session_token'

export function rememberReleasedEmailHold(
  context: object,
  hold: ReleasedEmailHold | null | undefined,
) {
  if (!hold) return
  Object.assign(context, { [RELEASED_EMAIL_HOLD]: hold })
}

export function releasedEmailHoldOf(context: object) {
  if (!(RELEASED_EMAIL_HOLD in context)) return undefined
  const hold: unknown = context[RELEASED_EMAIL_HOLD]
  if (
    hold &&
    typeof hold === 'object' &&
    'email' in hold &&
    typeof hold.email === 'string' &&
    'userId' in hold &&
    typeof hold.userId === 'string'
  ) {
    return { email: hold.email, userId: hold.userId }
  }
  return undefined
}

export async function releaseUnverifiedEmailHold(
  email: string,
  store: EmailHoldStore = db,
): Promise<EmailHold> {
  const taken = await takeUnverifiedEmailHold(email, store)
  if (taken) return 'released'
  const occupant = await store.query.user.findFirst({ where: { email } })
  if (!occupant) return 'free'
  return occupant.emailVerified ? 'verified' : 'free'
}

function addressIsUnowned(email: string) {
  return sql`not exists (select 1 from "user" occupied where occupied.email = ${email})`
}

// Forged tokens hit this path on every failed verify. A hold released
// seconds ago belongs to an in-flight claim, not a crash.
export const ORPHANED_EMAIL_HOLD_STALE_AFTER = '5 minutes'

function holdPlaceholderIsStale() {
  return sql`${user.updatedAt} < now() - ${ORPHANED_EMAIL_HOLD_STALE_AFTER}::interval`
}

function refuseUnverifiedHolderAddress() {
  throw new APIError('BAD_REQUEST', {
    code: EMAIL_ALREADY_ASSOCIATED_CODE,
    message: EMAIL_ALREADY_ASSOCIATED,
  })
}

export async function releaseUnverifiedPasswordSignUp(
  email: string,
  store: Pick<typeof db, 'delete'> = db,
) {
  await store
    .delete(user)
    .where(
      and(
        eq(user.email, email),
        eq(user.emailVerified, false),
        sql`exists (select 1 from ${account} where ${account.userId} = ${user.id} and ${account.providerId} = ${CREDENTIAL_PROVIDER_ID})`,
        sql`not exists (select 1 from ${account} where ${account.userId} = ${user.id} and ${account.providerId} <> ${CREDENTIAL_PROVIDER_ID})`,
      ),
    )
}

function hasProviderOtherThanPassword(userId: string) {
  return sql`exists (select 1 from ${account} where ${account.userId} = ${userId} and ${account.providerId} <> ${CREDENTIAL_PROVIDER_ID})`
}

export type ResetHandover = 'kept' | 'handed-over' | 'stale'

export async function handResetToMailboxOwner(
  identifier: string,
): Promise<ResetHandover> {
  return db.transaction(async (tx) => {
    const pending = (
      await tx
        .select()
        .from(verification)
        .where(eq(verification.identifier, identifier))
        .limit(1)
    ).at(0)
    if (!pending || pending.expiresAt < new Date()) return 'kept'
    const holder = await tx.query.user.findFirst({
      where: { id: pending.value },
    })
    if (!holder) return 'kept'
    if (emailIsUnverifiedHolderAddress(holder.email)) return 'stale'
    if (holder.emailVerified) return 'kept'
    const moved = await tx
      .update(user)
      .set({ email: unverifiedEmailPlaceholder(holder.email, holder.id) })
      .where(
        and(
          eq(user.id, holder.id),
          eq(user.email, holder.email),
          eq(user.emailVerified, false),
          hasProviderOtherThanPassword(holder.id),
        ),
      )
      .returning({ id: user.id })
    if (!moved[0]) return 'kept'
    const ownerId = globalThis.crypto.randomUUID()
    await tx.insert(user).values({
      id: ownerId,
      name: holder.email.split('@')[0] ?? holder.email,
      email: holder.email,
      emailVerified: false,
    })
    await tx
      .update(verification)
      .set({ value: ownerId })
      .where(eq(verification.identifier, identifier))
    await tx
      .delete(verification)
      .where(
        and(
          eq(verification.value, holder.id),
          like(verification.identifier, 'reset-password:%'),
        ),
      )
    return 'handed-over'
  })
}

export async function hasPasswordSignIn(userId: string) {
  const found = await db.query.account.findFirst({
    where: { userId, providerId: CREDENTIAL_PROVIDER_ID },
    columns: { id: true },
  })
  return Boolean(found)
}

export async function takeUnverifiedEmailHold(
  email: string,
  store: EmailHoldStore = db,
): Promise<ReleasedEmailHold | null> {
  if (emailIsUnverifiedHolderAddress(email)) return null
  await releaseUnverifiedPasswordSignUp(email, store)
  const occupant = await store.query.user.findFirst({ where: { email } })
  if (!occupant) return null
  if (occupant.emailVerified) return null
  // Another sign-in can verify this row after the read. The write keeps
  // the hold only if the occupant is still unverified at that address.
  const taken = await store
    .update(user)
    .set({ email: unverifiedEmailPlaceholder(email, occupant.id) })
    .where(
      and(
        eq(user.id, occupant.id),
        eq(user.email, email),
        eq(user.emailVerified, false),
      ),
    )
    .returning({ id: user.id })
  if (!taken[0]) return null
  return { email, userId: occupant.id }
}

export async function restoreUnverifiedEmailHold(
  hold: ReleasedEmailHold,
  store: EmailHoldStore = db,
): Promise<'restored' | 'kept'> {
  const holder = await store.query.user.findFirst({
    where: { id: hold.userId },
  })
  if (!holder) return 'kept'
  if (holder.email === hold.email) return 'restored'
  const placeholder = unverifiedEmailPlaceholder(hold.email, hold.userId)
  if (holder.email !== placeholder) return 'kept'

  const restored = await store
    .update(user)
    .set({ email: hold.email })
    .where(
      and(
        eq(user.id, hold.userId),
        eq(user.email, placeholder),
        eq(user.emailVerified, false),
        addressIsUnowned(hold.email),
      ),
    )
    .returning({ id: user.id })
  return restored[0] ? 'restored' : 'kept'
}

function oldestStaleUnverifiedHoldId(email: string) {
  const prefix = unverifiedEmailHoldPrefixPattern(email)
  const encoded = encodeHeldEmail(email)
  const suffix = `@${UNVERIFIED_EMAIL_HOLDER_DOMAIN}`
  return sql`(
    select holder.id
    from "user" as holder
    where holder.email like ${prefix} escape '\\'
    and holder.email = ${encoded} || '.' || holder.id || ${suffix}
    and holder.email_verified = false
    and holder.updated_at < now() - ${ORPHANED_EMAIL_HOLD_STALE_AFTER}::interval
    order by holder.updated_at asc, holder.id asc
    limit 1
  )`
}

export async function restoreOrphanedEmailHoldIfUnowned(
  email: string,
  store: EmailHoldStore = db,
): Promise<'restored' | 'kept'> {
  if (emailIsUnverifiedHolderAddress(email)) return 'kept'
  // Fresh rows stay put so a forged token cannot undo an in-flight claim.
  const restored = await store
    .update(user)
    .set({ email })
    .where(
      and(
        eq(user.id, oldestStaleUnverifiedHoldId(email)),
        eq(user.emailVerified, false),
        holdPlaceholderIsStale(),
        addressIsUnowned(email),
      ),
    )
    .returning({ id: user.id })
  return restored[0] ? 'restored' : 'kept'
}

function sessionTokenFromBody(body: object) {
  if ('token' in body && typeof body.token === 'string' && body.token) {
    return true
  }
  if (
    !('session' in body) ||
    body.session == null ||
    typeof body.session !== 'object'
  ) {
    return false
  }
  const session: Record<string, unknown> = { ...body.session }
  return typeof session.token === 'string' && Boolean(session.token)
}

function headersHaveSessionCookie(headers: Headers) {
  const lines =
    typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : []
  return lines.some((line) =>
    line.split('=', 1)[0].trim().endsWith(SESSION_TOKEN_COOKIE),
  )
}

export async function socialSignInFailed(returned: unknown, headers?: Headers) {
  if (returned == null) return true
  if (isAPIError(returned)) return true
  if (headers && headersHaveSessionCookie(headers)) return false
  if (returned instanceof Response) {
    if (headersHaveSessionCookie(returned.headers)) return false
    try {
      const body: unknown = await returned.clone().json()
      if (body && typeof body === 'object' && sessionTokenFromBody(body)) {
        return false
      }
    } catch {
      return true
    }
    return true
  }
  if (typeof returned !== 'object') return true
  return !sessionTokenFromBody(returned)
}

export async function restoreReleasedEmailHoldIfSignInFailed(
  context: object,
  body?: unknown,
) {
  const hold = releasedEmailHoldOf(context)
  const returned = 'returned' in context ? context.returned : undefined
  const headers =
    'responseHeaders' in context && context.responseHeaders instanceof Headers
      ? context.responseHeaders
      : undefined
  if (!(await socialSignInFailed(returned, headers))) return
  if (hold) {
    await restoreUnverifiedEmailHold(hold)
    return
  }
  const parsed = socialIdTokenFromBody(body)
  const email = parsed ? identityFromVerifiedJwt(parsed.token)?.email : null
  if (email) await restoreOrphanedEmailHoldIfUnowned(email)
}

export async function releaseUnverifiedEmailFromVerifiedSocial(
  body: unknown,
  providers: Array<SocialProviderVerify>,
  ctx?: VerifyIdTokenArgs[3],
): Promise<ReleasedEmailHold | null> {
  const parsed = socialIdTokenFromBody(body)
  if (!parsed) return null
  const provider = providers.find((item) => item.id === parsed.provider)
  if (!provider || !supportsIdTokenSignIn(provider)) return null
  if (
    !(await verifyProviderIdToken(provider, parsed.token, parsed.nonce, ctx))
  ) {
    const identity = identityFromVerifiedJwt(parsed.token)
    // Claims are untrusted here; restore still no-ops unless the address
    // is free and a placeholder encodes the holder's own id.
    if (identity?.email) await restoreOrphanedEmailHoldIfUnowned(identity.email)
    return null
  }

  const info = await provider.getUserInfo?.({ idToken: parsed.token })
  const fromProvider = info?.user?.email?.trim().toLowerCase()
  const emailVerified = info?.user
    ? isEmailVerifiedClaim(info.user.emailVerified)
    : false
  if (fromProvider && emailIsUnverifiedHolderAddress(fromProvider)) {
    refuseUnverifiedHolderAddress()
  }
  if (fromProvider && emailVerified) {
    // Do not restore first: this request is about to claim the address.
    return takeUnverifiedEmailHold(fromProvider)
  }

  // verifyIdToken already passed; reading claims is safe. Used when the
  // provider does not expose getUserInfo.
  const identity = identityFromVerifiedJwt(parsed.token)
  if (identity?.email && emailIsUnverifiedHolderAddress(identity.email)) {
    refuseUnverifiedHolderAddress()
  }
  if (identity?.emailVerified) return takeUnverifiedEmailHold(identity.email)
  const email = fromProvider ?? identity?.email
  if (email) await restoreOrphanedEmailHoldIfUnowned(email)
  return null
}
