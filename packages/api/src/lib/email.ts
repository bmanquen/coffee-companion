import { Resend } from 'resend'

const REPLY_TO = 'support@coffeecompanion.app'

function resendSender() {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return null

  const from = process.env.RESEND_FROM
  if (!from) {
    throw new Error('RESEND_FROM must be set whenever RESEND_API_KEY is')
  }

  return { emails: new Resend(apiKey).emails, from }
}

export function accountEmailsConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM)
}

export async function sendInterestConfirmation({
  to,
  name,
}: {
  to: string
  name?: string | null
}) {
  const sender = resendSender()
  if (!sender) return

  await sender.emails.send({
    from: sender.from,
    to,
    template: {
      id: 'pro-plus-waitlist',
      variables: { NAME: name?.trim() || 'there', USER_EMAIL: to },
    },
  })
}

async function sendAccountEmail({
  to,
  subject,
  text,
}: {
  to: string
  subject: string
  text: string
}) {
  const sender = resendSender()
  if (!sender) return

  const { error } = await sender.emails.send({
    from: sender.from,
    to,
    replyTo: REPLY_TO,
    subject,
    text,
  })
  if (error) {
    throw new Error(`Resend refused "${subject}": ${error.message}`)
  }
}

export function sendEmailVerification({
  to,
  url,
}: {
  to: string
  url: string
}) {
  return sendAccountEmail({
    to,
    subject: 'Verify your email for Coffee Companion',
    text: [
      'Welcome to Coffee Companion.',
      '',
      'Open this link to verify your email and finish creating your account:',
      url,
      '',
      'If you did not create an account, ignore this email.',
    ].join('\n'),
  })
}

export function sendPasswordReset({ to, url }: { to: string; url: string }) {
  return sendAccountEmail({
    to,
    subject: 'Set your Coffee Companion password',
    text: [
      'Open this link to set a new password for your Coffee Companion account:',
      url,
      '',
      'The link works once and expires in an hour. If you did not ask for it, ignore this email and your password stays as it is.',
    ].join('\n'),
  })
}

export function sendAccountAlreadyExists({
  to,
  signInUrl,
  forgotPasswordUrl,
}: {
  to: string
  signInUrl: string
  forgotPasswordUrl: string
}) {
  return sendAccountEmail({
    to,
    subject: 'You already have a Coffee Companion account',
    text: [
      'Someone, probably you, tried to create a Coffee Companion account with this email. You already have one.',
      '',
      'Sign in the way you did before:',
      signInUrl,
      '',
      'To sign in with a password, set one here:',
      forgotPasswordUrl,
      '',
      'If this was not you, ignore this email. Nothing about your account changed.',
    ].join('\n'),
  })
}
