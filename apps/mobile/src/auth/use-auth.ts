import { useEffect, useRef, useState } from 'react'
import { appleSignInAvailable, signInWithApple } from './apple'
import { apiBaseUrl } from './config'
import {
  authClient,
  clearClientSession,
  getSessionCookie,
  onDataRefused,
  refetchClientSession,
  sessionAtom,
} from './auth-client'
import {
  ERROR_INVALID_EMAIL,
  ERROR_PASSWORD_SIGN_UP_CLOSED,
  ERROR_PASSWORD_TOO_LONG,
  ERROR_PASSWORD_TOO_SHORT,
  ERROR_PLAY_SERVICES,
  ERROR_SESSION_ENDED,
  ERROR_SESSION_NOT_KEPT,
  ERROR_SIGN_IN_CONFLICT_BODY,
  ERROR_SIGN_IN_CONFLICT_TITLE,
  ERROR_SIGN_IN_FAILED,
  ERROR_SIGN_IN_UNAVAILABLE,
  ERROR_SIGN_OUT_FAILED,
  ERROR_WRONG_PASSWORD,
} from './copy'
import {
  PlayServicesMissing,
  SignInCancelled,
  SignInConflict,
  SignInUnavailable,
  failureMessage,
} from './errors'
import { signInWithGoogle, signOutGoogle } from './google'
import { logAuthFailure, serverFailureDetail } from './log'
import { e2eSignInUser } from './e2e'
import {
  clearSessionStore,
  readSessionCookie,
  restoreSessionCookie,
  writeE2EAuthCookie,
} from './session-store'

export type AuthMode = 'sign-in' | 'sign-up'

export type AuthSession = {
  user: {
    id: string
    name: string
    email: string
    deletedAt?: Date | string | null
  }
}

export type AuthError = {
  title: string
  body?: string
}

export type Auth = {
  session: AuthSession | null
  loading: boolean
  busy: boolean
  error: AuthError | null
  mode: AuthMode
  showApple: boolean
  setMode: (mode: AuthMode) => void
  signInGoogle: () => Promise<void>
  signInApple: () => Promise<void>
  signInE2E: () => Promise<void>
  signInEmail: (email: string, password: string) => Promise<void>
  signUpEmail: (name: string, email: string, password: string) => Promise<void>
  emailSentTo: string | null
  clearEmailSent: () => void
  clearError: () => void
  signOut: () => Promise<void>
  refreshSession: () => Promise<void>
}

const emailErrors: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: ERROR_WRONG_PASSWORD,
  PASSWORD_TOO_SHORT: ERROR_PASSWORD_TOO_SHORT,
  INVALID_EMAIL: ERROR_INVALID_EMAIL,
  PASSWORD_TOO_LONG: ERROR_PASSWORD_TOO_LONG,
  PASSWORD_SIGN_UP_CLOSED: ERROR_PASSWORD_SIGN_UP_CLOSED,
}

export function useAuth(): Auth {
  // expoClient's 1.6.26 types collapse useSession; the runtime payload is fine.
  const session: {
    data: AuthSession | null
    isPending: boolean
  } = authClient.useSession()
  const [mode, setMode] = useState<AuthMode>('sign-in')
  const [error, setError] = useState<AuthError | null>(null)
  const [busy, setBusy] = useState(false)
  const [emailSentTo, setEmailSentTo] = useState<string | null>(null)
  const inFlight = useRef(false)
  const checkingSession = useRef(false)
  const authChanges = useRef(0)
  const sessionCleanup = useRef(Promise.resolve())

  useEffect(
    () =>
      onDataRefused(async () => {
        if (checkingSession.current || inFlight.current) return
        if (!sessionAtom().get().data) return
        checkingSession.current = true
        try {
          const changesBefore = authChanges.current
          const cookie = await getSessionCookie().catch(() => '')
          const checked = await authClient.getSession()
          if (authChanges.current !== changesBefore) return
          if (checked.data || checked.error) return
          logAuthFailure('session-lost', {
            status: 401,
            code: cookie ? 'SESSION_ENDED' : 'NO_SESSION_COOKIE',
          })
          sessionCleanup.current = clearSessionStore().catch(
            (caught: unknown) => {
              logAuthFailure('session-lost', {
                ...serverFailureDetail(caught),
                message: failureMessage(caught),
              })
            },
          )
          await sessionCleanup.current
          if (authChanges.current !== changesBefore) return
          clearClientSession()
          setError({
            title: cookie ? ERROR_SESSION_ENDED : ERROR_SESSION_NOT_KEPT,
          })
        } catch (caught) {
          logAuthFailure('session-lost', {
            ...serverFailureDetail(caught),
            message: failureMessage(caught),
          })
        } finally {
          checkingSession.current = false
        }
      }),
    [],
  )

  const emailFailure = (
    failed: { code?: string; message?: string } | null,
    email: string,
  ) => {
    if (!failed) return
    if (failed.code === 'EMAIL_NOT_VERIFIED') {
      setEmailSentTo(email)
      return
    }
    const known = failed.code ? emailErrors[failed.code] : undefined
    if (known) {
      setError({ title: known })
      return
    }
    throw new Error(failed.message ?? failed.code ?? 'email sign-in failed')
  }

  const run = async (action: () => Promise<void>) => {
    if (inFlight.current) return
    inFlight.current = true
    authChanges.current += 1
    setError(null)
    setBusy(true)
    try {
      await sessionCleanup.current
      await action()
    } catch (caught) {
      if (caught instanceof SignInCancelled) return
      if (caught instanceof SignInUnavailable) {
        setError({ title: ERROR_SIGN_IN_UNAVAILABLE })
        return
      }
      if (caught instanceof PlayServicesMissing) {
        setError({ title: ERROR_PLAY_SERVICES })
        return
      }
      if (caught instanceof SignInConflict) {
        setError({
          title: ERROR_SIGN_IN_CONFLICT_TITLE,
          body: ERROR_SIGN_IN_CONFLICT_BODY,
        })
        return
      }
      const message = failureMessage(caught)
      logAuthFailure('sign-in', { ...serverFailureDetail(caught), message })
      setError({
        title: ERROR_SIGN_IN_FAILED,
        ...(__DEV__ ? { body: message } : {}),
      })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return {
    session: session.data,
    loading: session.isPending,
    busy,
    error,
    mode,
    showApple: appleSignInAvailable(),
    setMode,
    signInGoogle: () => run(signInWithGoogle),
    signInApple: () => run(signInWithApple),
    signInE2E: () =>
      run(async () => {
        const user = e2eSignInUser()
        if (!user) return
        const priorCookie = readSessionCookie()
        writeE2EAuthCookie(user)
        try {
          const data = await refetchClientSession()
          if (!data?.user) {
            throw new Error('E2E get-session returned no session')
          }
        } catch (failed) {
          try {
            await restoreSessionCookie(priorCookie)
          } catch (restoreFailed) {
            logAuthFailure('sign-in', {
              ...serverFailureDetail(restoreFailed),
              message: failureMessage(restoreFailed),
            })
          }
          throw failed
        }
      }),
    signInEmail: (email, password) =>
      run(async () => {
        const trimmed = email.trim()
        const { error: failed } = await authClient.signIn.email({
          email: trimmed,
          password,
        })
        emailFailure(failed, trimmed)
      }),
    signUpEmail: (name, email, password) =>
      run(async () => {
        const trimmed = email.trim()
        const { error: failed } = await authClient.signUp.email({
          name: name.trim(),
          email: trimmed,
          password,
          callbackURL: `${apiBaseUrl()}/dashboard`,
        })
        emailFailure(failed, trimmed)
        if (!failed) setEmailSentTo(trimmed)
      }),
    emailSentTo,
    clearEmailSent: () => setEmailSentTo(null),
    clearError: () => setError(null),
    signOut: async () => {
      if (inFlight.current) return
      inFlight.current = true
      authChanges.current += 1
      setError(null)
      setBusy(true)
      try {
        try {
          await signOutGoogle()
        } catch {
          // Google's client can throw while offline; the server session
          // still has to be revoked.
        }
        let remoteError: unknown
        try {
          remoteError = (await authClient.signOut()).error
        } catch (caught) {
          remoteError = caught
        }
        if (remoteError) {
          logAuthFailure('sign-out', {
            ...serverFailureDetail(remoteError),
            message: failureMessage(remoteError),
          })
        }
        try {
          await clearSessionStore()
        } catch (caught) {
          logAuthFailure('sign-out', {
            ...serverFailureDetail(caught),
            message: failureMessage(caught),
          })
          // A blank read-back proves nothing: a failed Android commit can
          // read back empty and still restore the session on restart.
          setError({ title: ERROR_SIGN_OUT_FAILED })
          return
        }
        clearClientSession()
      } finally {
        inFlight.current = false
        setBusy(false)
      }
    },
    refreshSession: async () => {
      const data = await refetchClientSession()
      const user = data?.user
      if (!user || ('deletedAt' in user && user.deletedAt)) {
        throw new Error('The session still reads the account as deleted')
      }
    },
  }
}
