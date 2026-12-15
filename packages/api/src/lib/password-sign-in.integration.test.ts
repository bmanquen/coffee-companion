import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import {
  SignJWT,
  UnsecuredJWT,
  exportJWK,
  exportPKCS8,
  generateKeyPair,
} from 'jose'
import { inArray } from 'drizzle-orm'
import { db } from '../db'
import { user } from '../db/schema'
import {
  APPLE_ISSUER,
  appleAccountOf,
  appleLocalJwks,
  signInWithAppleNative,
} from './apple'
import { auth } from './auth'
import type { AppleNativeConfig } from './apple'

type Sent = { to: string; subject: string; text: string; replyTo?: string }

const send = vi.hoisted(() =>
  vi.fn<(message: Sent) => Promise<{ data: { id: string }; error: null }>>(
    async () => ({ data: { id: 'sent' }, error: null }),
  ),
)
vi.mock('resend', () => ({
  Resend: class {
    emails = { send }
  },
}))

const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'
const password = 'correct horse battery staple'
const emails: Array<string> = []

function address(label: string) {
  const email = `${label}.${globalThis.crypto.randomUUID()}@example.com`
  emails.push(email)
  return email
}

const backgroundTasks: Array<Promise<unknown>> = []

function request(path: string, body: unknown) {
  return auth.handler(
    new Request(`${baseURL}/api/auth${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: baseURL },
      body: JSON.stringify(body),
    }),
  )
}

async function post(path: string, body: unknown) {
  const response = await request(path, body)
  await Promise.all(backgroundTasks.splice(0))
  return response
}

function mailTo(to: string) {
  return send.mock.calls
    .map(([message]) => message)
    .filter((message) => message.to === to)
}

function firstMailTo(to: string) {
  const first = mailTo(to).at(0)
  if (!first) throw new Error(`no email to ${to}`)
  return first
}

function linkIn(text: string) {
  const found = text.match(/https?:\/\/\S+/)
  if (!found) throw new Error(`no link in: ${text}`)
  return new URL(found[0])
}

async function usersAt(email: string) {
  return db.query.user.findMany({ where: { email } })
}

async function googleProvider() {
  const context = await auth.$context
  const providers: Array<{
    id: string
    options?: { verifyIdToken?: (token: string) => Promise<boolean> }
    getUserInfo: (token: { idToken: string }) => Promise<unknown>
  }> = context.socialProviders
  const google = providers.find((item) => item.id === 'google')
  if (!google) throw new Error('google is not configured')
  return google
}

function googleIdToken(email: string) {
  return new UnsecuredJWT({
    email,
    email_verified: true,
    name: 'Google User',
    sub: globalThis.crypto.randomUUID(),
  }).encode()
}

async function signInGoogle(email: string) {
  const google = await googleProvider()
  const saved = google.options
  google.options = { ...saved, verifyIdToken: async () => true }
  try {
    return await post('/sign-in/social', {
      provider: 'google',
      idToken: { token: googleIdToken(email) },
    })
  } finally {
    google.options = saved
  }
}

async function signInAppleWithClientEmail(email: string) {
  const pair = await generateKeyPair('ES256', { extractable: true })
  const jwk = await exportJWK(pair.publicKey)
  jwk.kid = 'PWKEY1'
  jwk.alg = 'ES256'
  jwk.use = 'sig'
  const config: AppleNativeConfig = {
    bundleId: 'dev.offbyonelabs.coffeecompanion',
    teamId: 'TEAMPW0001',
    keyId: 'PWKEY1',
    privateKey: await exportPKCS8(pair.privateKey),
  }
  const subject = `apple.${globalThis.crypto.randomUUID()}`
  const identityToken = await new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: 'PWKEY1' })
    .setIssuer(APPLE_ISSUER)
    .setAudience(config.bundleId)
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(pair.privateKey)
  const signedIn = await signInWithAppleNative(
    { identityToken, authorizationCode: 'auth-apple', email },
    config,
    {
      verifyKey: appleLocalJwks([jwk]),
      fetch: async () =>
        Response.json({
          refresh_token: 'rt',
          access_token: 'at',
          id_token: identityToken,
        }),
    },
  )
  return signedIn.user.id
}

async function resetTokenFor(email: string) {
  send.mockClear()
  await post('/request-password-reset', {
    email,
    redirectTo: '/reset-password',
  })
  return linkIn(firstMailTo(email).text).pathname.split('/').at(-1)
}

async function resetPasswordFor(email: string, newPassword: string) {
  const token = await resetTokenFor(email)
  return post('/reset-password', { token, newPassword })
}

async function signUp(email: string) {
  return post('/sign-up/email', { email, password, name: 'Ada' })
}

describe('email and password sign-in', () => {
  const original = { ...process.env }

  beforeEach(async () => {
    const { options } = await auth.$context
    options.advanced.backgroundTasks.handler = (task: Promise<unknown>) => {
      backgroundTasks.push(task)
    }
    process.env.RESEND_API_KEY = 'test-key'
    process.env.RESEND_FROM = 'Coffee Companion <no-reply@coffeecompanion.app>'
  })

  afterEach(() => {
    process.env = { ...original }
    send.mockClear()
  })

  afterAll(async () => {
    await db.delete(user).where(inArray(user.email, emails))
    await db.$client.end()
  })

  it('refuses sign-up while no sender is configured', async () => {
    delete process.env.RESEND_API_KEY
    const email = address('closed')

    const response = await signUp(email)

    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({
      code: 'PASSWORD_SIGN_UP_CLOSED',
    })
    expect(await usersAt(email)).toEqual([])
  })

  it('refuses sign-in until the emailed link is opened, then signs in', async () => {
    const email = address('verify')

    expect((await signUp(email)).status).toBe(200)
    const verification = firstMailTo(email)
    expect(verification.subject).toMatch(/Verify your email/)
    expect(verification.replyTo).toBe('support@coffeecompanion.app')

    const early = await post('/sign-in/email', { email, password })
    expect(early.status).toBe(403)
    expect(await early.json()).toMatchObject({ code: 'EMAIL_NOT_VERIFIED' })

    const verified = await auth.handler(new Request(linkIn(verification.text)))
    expect(verified.status).toBeLessThan(400)

    const signedIn = await post('/sign-in/email', { email, password })
    expect(signedIn.status).toBe(200)
    expect(await signedIn.json()).toMatchObject({ user: { email } })
  })

  it('keeps one account when a Google user signs up with a password, and tells them by email', async () => {
    const email = address('google-first')
    await signInGoogle(email)
    const [google] = await usersAt(email)

    const response = await signUp(email)

    expect(response.status).toBe(200)
    expect(await usersAt(email)).toEqual([google])
    expect(mailTo(email).map((message) => message.subject)).toEqual([
      'You already have a Coffee Companion account',
    ])
  })

  it('adds a password to a Google account through the reset email', async () => {
    const email = address('add-password')
    await signInGoogle(email)
    const [google] = await usersAt(email)

    expect(
      (
        await post('/request-password-reset', {
          email,
          redirectTo: '/reset-password',
        })
      ).status,
    ).toBe(200)
    const token = linkIn(firstMailTo(email).text).pathname.split('/').at(-1)
    expect(
      (await post('/reset-password', { token, newPassword: password })).status,
    ).toBe(200)

    const signedIn = await post('/sign-in/email', { email, password })
    expect(signedIn.status).toBe(200)
    expect(await signedIn.json()).toMatchObject({ user: { id: google.id } })
  })

  it('verifies the address of an unverified sign-up whose owner resets the password', async () => {
    const email = address('reset-verifies')
    await signUp(email)
    send.mockClear()

    await post('/request-password-reset', {
      email,
      redirectTo: '/reset-password',
    })
    const token = linkIn(firstMailTo(email).text).pathname.split('/').at(-1)
    await post('/reset-password', { token, newPassword: `${password}!` })

    const signedIn = await post('/sign-in/email', {
      email,
      password: `${password}!`,
    })
    expect(signedIn.status).toBe(200)
  })

  it('lets a verified Google sign-in take an address held by an unverified password sign-up', async () => {
    const email = address('squatted')
    await signUp(email)
    const [squatter] = await usersAt(email)

    const result = await signInGoogle(email)

    expect(result.status).toBe(200)
    const owners = await usersAt(email)
    expect(owners).toHaveLength(1)
    expect(owners[0].id).not.toBe(squatter.id)
    expect(owners[0].emailVerified).toBe(true)
  })
  it('releases an unverified password sign-up when Google returns a verified profile on the web redirect', async () => {
    const email = address('squatted-web')
    await signUp(email)
    expect(await usersAt(email)).toHaveLength(1)

    await (
      await googleProvider()
    ).getUserInfo({ idToken: googleIdToken(email) })

    expect(await usersAt(email)).toEqual([])
  })

  it('gives the mailbox owner a fresh account instead of the Apple identity that only claimed the address', async () => {
    const email = address('apple-claimed')
    const appleHolder = await signInAppleWithClientEmail(email)

    expect((await resetPasswordFor(email, password)).status).toBe(200)
    const signedIn = await post('/sign-in/email', { email, password })

    expect(signedIn.status).toBe(200)
    const body: unknown = await signedIn.json()
    const ownerId =
      body &&
      typeof body === 'object' &&
      'user' in body &&
      body.user &&
      typeof body.user === 'object' &&
      'id' in body.user
        ? body.user.id
        : undefined
    expect(ownerId).toEqual(expect.any(String))
    expect(ownerId).not.toBe(appleHolder)
    expect(await appleAccountOf(String(ownerId))).toBeUndefined()
    const holder = await db.query.user.findFirst({ where: { id: appleHolder } })
    expect(holder?.email).not.toBe(email)
    emails.push(holder?.email ?? '')
  })

  it('refuses a second reset link for an address already handed over from an Apple sign-in', async () => {
    const email = address('apple-two-links')
    const appleHolder = await signInAppleWithClientEmail(email)
    const first = await resetTokenFor(email)
    const second = await resetTokenFor(email)

    await post('/reset-password', { token: first, newPassword: password })
    const replay = await post('/reset-password', {
      token: second,
      newPassword: `${password}!`,
    })

    expect(replay.status).toBe(400)
    const holder = await db.query.user.findFirst({ where: { id: appleHolder } })
    emails.push(holder?.email ?? '')
    expect(
      (
        await post('/sign-in/email', {
          email: holder?.email,
          password: `${password}!`,
        })
      ).status,
    ).not.toBe(200)
    expect((await post('/sign-in/email', { email, password })).status).toBe(200)
  })

  it('leaves an Apple sign-in holding its address when the new password is too short', async () => {
    const email = address('apple-short')
    const appleHolder = await signInAppleWithClientEmail(email)

    const response = await resetPasswordFor(email, 'short')

    expect(response.status).toBe(400)
    expect(await usersAt(email)).toEqual([
      expect.objectContaining({ id: appleHolder }),
    ])
  })

  it('answers a reset request for a registered address without waiting for the email to send', async () => {
    const email = address('reset-timing')
    await signInGoogle(email)
    send.mockImplementationOnce(() => new Promise(() => {}))

    const answered = await Promise.race([
      request('/request-password-reset', {
        email,
        redirectTo: '/reset-password',
      }).then((response) => response.status),
      new Promise<string>((resolve) => {
        setTimeout(() => resolve('still waiting'), 1000)
      }),
    ])

    expect(answered).toBe(200)
    backgroundTasks.splice(0)
  })

  it('refuses password reset requests while no sender is configured', async () => {
    delete process.env.RESEND_FROM
    const email = address('reset-closed')
    await signInGoogle(email)
    send.mockClear()

    const response = await post('/request-password-reset', {
      email,
      redirectTo: '/reset-password',
    })

    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({
      code: 'PASSWORD_RESET_CLOSED',
    })
    expect(mailTo(email)).toEqual([])
  })

  it('sends no verification email for an address held only by an unverified Apple sign-in', async () => {
    const email = address('apple-verify')
    await signInAppleWithClientEmail(email)
    send.mockClear()

    await post('/send-verification-email', { email })

    expect(mailTo(email)).toEqual([])
  })
})
