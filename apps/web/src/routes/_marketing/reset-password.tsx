import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { H1 } from '@/components/typography/h1'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { authClient } from '@/lib/auth-client'
import { marketingHead } from '@/lib/marketing-head'
import { SOMETHING_WENT_WRONG } from './sign-in'

export const Route = createFileRoute('/_marketing/reset-password')({
  head: () =>
    marketingHead({
      title: 'Set your password — Coffee Companion',
      description: 'Set a new Coffee Companion password.',
      path: '/reset-password',
    }),
  validateSearch: (search: Record<string, unknown>) => ({
    ...(typeof search.token === 'string' && search.token
      ? { token: search.token }
      : {}),
  }),
  component: ResetPasswordRoute,
})

function ResetPasswordRoute() {
  const { token } = Route.useSearch()
  return (
    <ResetPasswordScreen
      token={token}
      resetPassword={async (newPassword, resetToken) => {
        const { error } = await authClient.resetPassword({
          newPassword,
          token: resetToken,
        })
        if (!error) return null
        if (error.code === 'INVALID_TOKEN') return EXPIRED
        if (error.code === 'PASSWORD_TOO_SHORT') {
          return 'Use a password of at least 8 characters.'
        }
        return error.message ?? SOMETHING_WENT_WRONG
      }}
    />
  )
}

const EXPIRED = 'This link has expired or was already used. Ask for a new one.'

export function ResetPasswordScreen({
  token,
  resetPassword,
}: {
  token?: string
  resetPassword: (newPassword: string, token: string) => Promise<string | null>
}) {
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(token ? null : EXPIRED)
  const [done, setDone] = useState(false)

  if (done) {
    return (
      <div className="mx-auto flex max-w-sm flex-col gap-4 py-16">
        <H1 className="text-3xl">Password set</H1>
        <p className="text-muted-foreground">
          You're signed out everywhere. Sign in with your email and new
          password.
        </p>
        <Button asChild>
          <a href="/sign-in">Sign in</a>
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6 py-16">
      <H1 className="text-3xl">Set your password</H1>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault()
          if (!token) return
          setPending(true)
          setMessage(null)
          try {
            const failed = await resetPassword(password, token)
            if (failed) setMessage(failed)
            else setDone(true)
          } catch {
            setMessage(SOMETHING_WENT_WRONG)
          } finally {
            setPending(false)
          }
        }}
      >
        <Field>
          <FieldLabel htmlFor="password">New password</FieldLabel>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            disabled={!token}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setMessage(null)
            }}
          />
        </Field>
        {message ? <FieldError>{message}</FieldError> : null}
        <Button type="submit" disabled={pending || !token}>
          Set password
        </Button>
      </form>
      <a href="/forgot-password" className="text-sm underline">
        Get a new link
      </a>
    </div>
  )
}
