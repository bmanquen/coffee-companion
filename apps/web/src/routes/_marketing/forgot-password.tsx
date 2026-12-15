import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { H1 } from '@/components/typography/h1'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { authClient } from '@/lib/auth-client'
import { marketingHead } from '@/lib/marketing-head'
import { useTRPC } from '@/integrations/trpc/react'
import { SOMETHING_WENT_WRONG } from './sign-in'

export const Route = createFileRoute('/_marketing/forgot-password')({
  head: () =>
    marketingHead({
      title: 'Forgot password — Coffee Companion',
      description: 'Get a link to set your Coffee Companion password.',
      path: '/forgot-password',
    }),
  component: ForgotPasswordRoute,
})

function ForgotPasswordRoute() {
  const trpc = useTRPC()
  const open = useQuery(trpc.account.passwordSignUpOpen.queryOptions())
  if (open.isPending) return null
  return (
    <ForgotPasswordScreen
      open={open.data === true}
      requestReset={async (email) => {
        const { error } = await authClient.requestPasswordReset({
          email,
          redirectTo: '/reset-password',
        })
        return error ? (error.message ?? SOMETHING_WENT_WRONG) : null
      }}
    />
  )
}

export function ForgotPasswordScreen({
  open,
  requestReset,
}: {
  open: boolean
  requestReset: (email: string) => Promise<string | null>
}) {
  const [email, setEmail] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)

  if (sentTo) {
    return (
      <div className="mx-auto flex max-w-sm flex-col gap-4 py-16">
        <H1 className="text-3xl">Check your email</H1>
        <p className="text-muted-foreground">
          If <span className="font-medium text-foreground">{sentTo}</span> has a
          Coffee Companion account, we sent it a link to set a password. The
          link works once and expires in an hour.
        </p>
        <p className="text-sm text-muted-foreground">
          If you signed up with Google or Apple, setting a password lets you
          sign in with your email too. It's the same account.
        </p>
      </div>
    )
  }

  if (!open) {
    return (
      <div className="mx-auto flex max-w-sm flex-col gap-4 py-16">
        <H1 className="text-3xl">Forgot password</H1>
        <p className="text-muted-foreground">
          Password reset emails aren't available yet. Sign in with your
          password, or with Google or Apple.
        </p>
        <a href="/sign-in" className="text-sm underline">
          Back to sign in
        </a>
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6 py-16">
      <H1 className="text-3xl">Forgot password</H1>
      <p className="text-muted-foreground">
        Enter your email and we'll send you a link to set a new password.
      </p>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault()
          setPending(true)
          setMessage(null)
          try {
            const failed = await requestReset(email.trim())
            if (failed) setMessage(failed)
            else setSentTo(email.trim())
          } catch {
            setMessage(SOMETHING_WENT_WRONG)
          } finally {
            setPending(false)
          }
        }}
      >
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
        {message ? <FieldError>{message}</FieldError> : null}
        <Button type="submit" disabled={pending}>
          Send link
        </Button>
      </form>
      <a href="/sign-in" className="text-sm underline">
        Back to sign in
      </a>
    </div>
  )
}
