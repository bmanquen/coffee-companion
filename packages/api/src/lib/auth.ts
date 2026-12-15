import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from 'better-auth/api'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { stripe } from '@better-auth/stripe'
import { expo } from '@better-auth/expo'
import { eq } from 'drizzle-orm'
import { db } from '../db'
import * as schema from '../db/auth-schema'
import {
  handResetToMailboxOwner,
  hasPasswordSignIn,
  releaseUnverifiedEmailFromVerifiedSocial,
  releaseUnverifiedPasswordSignUp,
  rememberReleasedEmailHold,
  restoreReleasedEmailHoldIfSignInFailed,
} from './account-email-hold'
import {
  accountEmailsConfigured,
  sendAccountAlreadyExists,
  sendEmailVerification,
  sendPasswordReset,
} from './email'
import { accountOptions } from './account-linking'
import { hasLiveStoreSubscription } from './allowance'
import { appleNativeSignIn } from './apple-native-plugin'
import { trustedAuthOrigins } from './auth-origins'
import {
  billingConfig,
  hasLiveSubscription,
  managedPaymentsParams,
} from './billing'

const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'

export const PASSWORD_SIGN_UP_CLOSED = 'PASSWORD_SIGN_UP_CLOSED'

export const PASSWORD_RESET_CLOSED = 'PASSWORD_RESET_CLOSED'

function resetTokenFrom(source: unknown) {
  if (!source || typeof source !== 'object' || !('token' in source)) return
  return typeof source.token === 'string' && source.token
    ? source.token
    : undefined
}

function newPasswordFrom(source: unknown) {
  if (!source || typeof source !== 'object' || !('newPassword' in source)) {
    return ''
  }
  return typeof source.newPassword === 'string' ? source.newPassword : ''
}

async function markEmailVerified(userId: string) {
  await db
    .update(schema.user)
    .set({ emailVerified: true })
    .where(eq(schema.user.id, userId))
}

const googleClientIds = [
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_IOS_CLIENT_ID,
  process.env.GOOGLE_ANDROID_CLIENT_ID,
].filter((id): id is string => Boolean(id))

// Resolved here, at import, so a deployment missing a price fails on the way up
// rather than under the first customer to press Subscribe. Null switches
// billing off entirely, which is how a fresh clone and CI run.
const billing = billingConfig()

export const auth = betterAuth({
  baseURL,
  trustedOrigins: trustedAuthOrigins(baseURL),
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  account: accountOptions,
  user: {
    additionalFields: {
      deletedAt: {
        type: 'date',
        required: false,
        input: false,
      },
    },
  },
  advanced: {
    backgroundTasks: {
      handler: (task: Promise<unknown>) => {
        void task
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: ({ user, url }) =>
      sendPasswordReset({ to: user.email, url }),
    onPasswordReset: ({ user }) => markEmailVerified(user.id),
    onExistingUserSignUp: ({ user }) =>
      sendAccountAlreadyExists({
        to: user.email,
        signInUrl: `${baseURL}/sign-in`,
        forgotPasswordUrl: `${baseURL}/forgot-password`,
      }),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      if (!(await hasPasswordSignIn(user.id))) return
      await sendEmailVerification({ to: user.email, url })
    },
  },
  socialProviders: {
    google: {
      mapProfileToUser: async (profile) => {
        if (profile.email_verified) {
          await releaseUnverifiedPasswordSignUp(profile.email.toLowerCase())
        }
        return {}
      },
      clientId:
        googleClientIds.length <= 1
          ? (googleClientIds.at(0) ?? process.env.GOOGLE_CLIENT_ID ?? '')
          : googleClientIds,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    },
  },
  hooks: {
    // A user holds one Subscription at a time. Changing it is the billing
    // portal's job; Checkout only ever sells the first one.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === '/sign-up/email' && !accountEmailsConfigured()) {
        throw new APIError('FORBIDDEN', {
          code: PASSWORD_SIGN_UP_CLOSED,
          message: 'Creating an account with a password is not open yet.',
        })
      }
      if (
        ctx.path === '/request-password-reset' &&
        !accountEmailsConfigured()
      ) {
        throw new APIError('FORBIDDEN', {
          code: PASSWORD_RESET_CLOSED,
          message: 'Password reset is not available yet.',
        })
      }
      if (ctx.path === '/reset-password') {
        const token = resetTokenFrom(ctx.body) ?? resetTokenFrom(ctx.query)
        const newPassword = newPasswordFrom(ctx.body)
        const { minPasswordLength, maxPasswordLength } =
          ctx.context.password.config
        if (
          !token ||
          newPassword.length < minPasswordLength ||
          newPassword.length > maxPasswordLength
        ) {
          return
        }
        const handover = await handResetToMailboxOwner(
          `reset-password:${token}`,
        )
        if (handover === 'stale') {
          throw new APIError('BAD_REQUEST', {
            code: 'INVALID_TOKEN',
            message: 'This link has expired or was already used.',
          })
        }
        return
      }
      if (ctx.path === '/sign-in/social') {
        // Release only after the provider verifies the id token. An
        // unverified decode would let a forged JWT steal an unused address.
        rememberReleasedEmailHold(
          ctx.context,
          await releaseUnverifiedEmailFromVerifiedSocial(
            ctx.body,
            ctx.context.socialProviders,
            ctx,
          ),
        )
        return
      }
      if (ctx.path !== '/subscription/upgrade') return
      const found = await getSessionFromCtx<{
        stripeCustomerId?: string | null
      }>(ctx)
      if (!found) return
      if (await hasLiveStoreSubscription(found.user.id)) {
        throw new APIError('BAD_REQUEST', {
          code: 'ALREADY_SUBSCRIBED',
          message:
            'You already subscribe through the App Store or Google Play. Change it there.',
        })
      }
      const customerId = found.user.stripeCustomerId
      if (!customerId || !(await hasLiveSubscription(customerId))) return
      throw new APIError('BAD_REQUEST', {
        code: 'ALREADY_SUBSCRIBED',
        message:
          'You already have a subscription. Change it from your account settings.',
      })
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== '/sign-in/social') return
      // hooks.before already committed the release; put the address back if
      // sign-in then failed so the unverified Apple user keeps it.
      await restoreReleasedEmailHoldIfSignInFailed(ctx.context, ctx.body)
    }),
  },
  plugins: [
    expo(),
    appleNativeSignIn(),
    tanstackStartCookies(),
    ...(billing
      ? [
          stripe({
            stripeClient: billing.client,
            stripeWebhookSecret: billing.webhookSecret,
            subscription: {
              enabled: true,
              plans: billing.plans,
              getCheckoutSessionParams: () => ({
                params: managedPaymentsParams(),
              }),
            },
          }),
        ]
      : []),
  ],
})
