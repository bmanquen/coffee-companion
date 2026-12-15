import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { H1 } from '@/components/typography/h1'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { authClient } from '@/lib/auth-client'
import { marketingHead } from '@/lib/marketing-head'
import { signInFromSearch, signInPath } from '@/lib/sign-in-search'
import { useTRPC } from '@/integrations/trpc/react'

export const Route = createFileRoute('/_marketing/sign-in')({
  head: () =>
    marketingHead({
      title: 'Sign in — Coffee Companion',
      description: 'Sign in to Coffee Companion.',
      path: '/sign-in',
    }),
  validateSearch: signInFromSearch,
  component: SignInRoute,
})

export type SignInOutcome =
  | { kind: 'signed-in' }
  | { kind: 'unverified' }
  | { kind: 'failed'; message: string }

export type SignUpOutcome =
  { kind: 'check-email' } | { kind: 'failed'; message: string }

export const SOMETHING_WENT_WRONG = 'Something went wrong. Try again.'

const failureMessages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't match.",
  PASSWORD_TOO_SHORT: 'Use a password of at least 8 characters.',
  PASSWORD_TOO_LONG: 'Use a password of at most 128 characters.',
  INVALID_EMAIL: 'Enter a valid email address.',
  PASSWORD_SIGN_UP_CLOSED:
    'Creating an account with a password is not open yet. Continue with Google instead.',
}

function failure(error: { code?: string; message?: string }): {
  kind: 'failed'
  message: string
} {
  return {
    kind: 'failed',
    message:
      (error.code && failureMessages[error.code]) ||
      error.message ||
      SOMETHING_WENT_WRONG,
  }
}

function SignInRoute() {
  const { redirect, mode } = Route.useSearch()
  const trpc = useTRPC()
  const signUpOpen = useQuery(trpc.account.passwordSignUpOpen.queryOptions())
  const destination = redirect ?? '/dashboard'

  return (
    <SignInScreen
      initialMode={mode ?? 'sign-in'}
      signUpOpen={signUpOpen.data === true}
      onGoogle={() =>
        authClient.signIn.social({
          provider: 'google',
          callbackURL: destination,
          errorCallbackURL: signInPath(redirect),
        })
      }
      signIn={async (email, password) => {
        const { error } = await authClient.signIn.email({
          email,
          password,
          callbackURL: destination,
        })
        if (error?.code === 'EMAIL_NOT_VERIFIED') return { kind: 'unverified' }
        if (error) return failure(error)
        window.location.href = destination
        return { kind: 'signed-in' }
      }}
      signUp={async (name, email, password) => {
        const { error } = await authClient.signUp.email({
          name,
          email,
          password,
          callbackURL: destination,
        })
        if (error) return failure(error)
        return { kind: 'check-email' }
      }}
    />
  )
}

export function SignInScreen({
  initialMode,
  signUpOpen,
  onGoogle,
  signIn,
  signUp,
}: {
  initialMode: 'sign-in' | 'sign-up'
  signUpOpen: boolean
  onGoogle: () => void
  signIn: (email: string, password: string) => Promise<SignInOutcome>
  signUp: (
    name: string,
    email: string,
    password: string,
  ) => Promise<SignUpOutcome>
}) {
  const [mode, setMode] = useState(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)

  const creating = mode === 'sign-up' && signUpOpen

  if (sentTo) {
    return (
      <div className="mx-auto flex max-w-sm flex-col gap-4 py-16">
        <H1 className="text-3xl">Check your email</H1>
        <p className="text-muted-foreground">
          We sent a link to{' '}
          <span className="font-medium text-foreground">{sentTo}</span>. Open it
          to verify your email, then you're signed in.
        </p>
        <p className="text-sm text-muted-foreground">
          No email after a few minutes? Check your spam folder, or sign in again
          to get a new link.
        </p>
      </div>
    )
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setPending(true)
    setMessage(null)
    try {
      if (creating) {
        const outcome = await signUp(name.trim(), email.trim(), password)
        if (outcome.kind === 'check-email') setSentTo(email.trim())
        else setMessage(outcome.message)
        return
      }
      const outcome = await signIn(email.trim(), password)
      if (outcome.kind === 'unverified') setSentTo(email.trim())
      if (outcome.kind === 'failed') setMessage(outcome.message)
    } catch {
      setMessage(SOMETHING_WENT_WRONG)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6 py-16">
      <H1 className="text-3xl">
        {creating ? 'Create your account' : 'Sign in'}
      </H1>
      <Button variant="outline" onClick={onGoogle}>
        Continue with Google
      </Button>
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or with email
        <span className="h-px flex-1 bg-border" />
      </div>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        {creating ? (
          <Field>
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input
              id="name"
              autoComplete="name"
              required
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setMessage(null)
              }}
            />
          </Field>
        ) : null}
        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              setMessage(null)
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            type="password"
            autoComplete={creating ? 'new-password' : 'current-password'}
            required
            minLength={8}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setMessage(null)
            }}
          />
        </Field>
        {message ? <FieldError>{message}</FieldError> : null}
        <Button type="submit" disabled={pending}>
          {creating ? 'Create account' : 'Sign in'}
        </Button>
      </form>
      <div className="flex flex-col gap-2 text-sm">
        {creating || !signUpOpen ? null : (
          <a href="/forgot-password" className="underline">
            Forgot password?
          </a>
        )}
        {signUpOpen ? (
          <button
            type="button"
            className="self-start underline"
            onClick={() => {
              setMessage(null)
              setMode(creating ? 'sign-in' : 'sign-up')
            }}
          >
            {creating
              ? 'Already have an account? Sign in'
              : 'New here? Create an account'}
          </button>
        ) : null}
      </div>
    </div>
  )
}
