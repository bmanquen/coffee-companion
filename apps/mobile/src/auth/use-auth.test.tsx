import { act, renderHook } from '@testing-library/react-native'
import {
  ERROR_PLAY_SERVICES,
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
  SignInFailed,
  SignInUnavailable,
} from './errors'
import { apiBaseUrl } from './config'
import { E2E_USER_ENV, E2E_USER_WITH_DATA } from './e2e'
import { useAuth } from './use-auth'

const mockSession: { current: null | { user: { name: string } } } = {
  current: null,
}
const mocks = {
  signInWithGoogle: jest.fn(),
  signInWithApple: jest.fn(),
  signOutGoogle: jest.fn(),
  signOut: jest.fn(),
  getSession: jest.fn(),
  signInEmail: jest.fn(),
  signUpEmail: jest.fn(),
  refetchClientSession: jest.fn(),
  clearClientSession: jest.fn(),
  clearSessionStore: jest.fn(),
  writeE2EAuthCookie: jest.fn(),
  readSessionCookie: jest.fn(),
  restoreSessionCookie: jest.fn(),
  appleAvailable: true,
  pending: false,
}

jest.mock('./apple', () => ({
  appleSignInAvailable: () => mocks.appleAvailable,
  signInWithApple: () => mocks.signInWithApple(),
}))

jest.mock('./google', () => ({
  signInWithGoogle: () => mocks.signInWithGoogle(),
  signOutGoogle: () => mocks.signOutGoogle(),
}))

jest.mock('./session-store', () => ({
  ...jest.requireActual('./session-store'),
  clearSessionStore: () => mocks.clearSessionStore(),
  writeE2EAuthCookie: (userId: string) => mocks.writeE2EAuthCookie(userId),
  readSessionCookie: () => mocks.readSessionCookie(),
  restoreSessionCookie: (raw: string | null) => mocks.restoreSessionCookie(raw),
}))

jest.mock('./auth-client', () => ({
  authClient: {
    useSession: () => ({ data: mockSession.current, isPending: mocks.pending }),
    signOut: () => mocks.signOut(),
    getSession: (...args: Array<unknown>) => mocks.getSession(...args),
    signIn: { email: (input: unknown) => mocks.signInEmail(input) },
    signUp: { email: (input: unknown) => mocks.signUpEmail(input) },
  },
  refetchClientSession: () => mocks.refetchClientSession(),
  clearClientSession: () => mocks.clearClientSession(),
  onDataRefused: () => () => {},
  getSessionCookie: () => Promise.resolve(''),
}))

describe('useAuth', () => {
  let consoleError: jest.SpyInstance
  const previousE2EUser = process.env[E2E_USER_ENV]

  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
    mocks.signInWithGoogle.mockReset()
    mocks.signInWithApple.mockReset()
    mocks.signOutGoogle.mockReset()
    mocks.signOut.mockReset()
    mocks.signOut.mockResolvedValue({})
    mocks.getSession.mockReset()
    mocks.refetchClientSession.mockReset()
    mocks.clearClientSession.mockReset()
    mocks.clearSessionStore.mockReset()
    mocks.writeE2EAuthCookie.mockReset()
    mocks.readSessionCookie.mockReset()
    mocks.restoreSessionCookie.mockReset()
    mocks.readSessionCookie.mockReturnValue(null)
    mocks.restoreSessionCookie.mockResolvedValue(undefined)
    mocks.appleAvailable = true
    mockSession.current = null
    mocks.pending = false
  })

  afterEach(() => {
    consoleError.mockRestore()
    if (previousE2EUser === undefined) delete process.env[E2E_USER_ENV]
    else process.env[E2E_USER_ENV] = previousE2EUser
  })

  it('swallows a cancelled press', async () => {
    mocks.signInWithGoogle.mockRejectedValueOnce(new SignInCancelled())
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signInGoogle()
    })

    expect(result.current.error).toBeNull()
  })

  it('names the failures a user can see', async () => {
    const { result } = await renderHook(() => useAuth())

    mocks.signInWithGoogle.mockRejectedValueOnce(new SignInUnavailable())
    await act(async () => {
      await result.current.signInGoogle()
    })
    expect(result.current.error).toEqual({ title: ERROR_SIGN_IN_UNAVAILABLE })

    mocks.signInWithGoogle.mockRejectedValueOnce(new PlayServicesMissing())
    await act(async () => {
      await result.current.signInGoogle()
    })
    expect(result.current.error).toEqual({ title: ERROR_PLAY_SERVICES })

    mocks.signInWithGoogle.mockRejectedValueOnce(new SignInFailed())
    await act(async () => {
      await result.current.signInGoogle()
    })
    expect(result.current.error).toEqual({
      title: ERROR_SIGN_IN_FAILED,
      body: 'failed',
    })

    mocks.signInWithGoogle.mockRejectedValueOnce(new SignInConflict())
    await act(async () => {
      await result.current.signInGoogle()
    })
    expect(result.current.error).toEqual({
      title: ERROR_SIGN_IN_CONFLICT_TITLE,
      body: ERROR_SIGN_IN_CONFLICT_BODY,
    })

    mocks.signInWithApple.mockRejectedValueOnce(new SignInConflict())
    await act(async () => {
      await result.current.signInApple()
    })
    expect(result.current.error).toEqual({
      title: ERROR_SIGN_IN_CONFLICT_TITLE,
      body: ERROR_SIGN_IN_CONFLICT_BODY,
    })
  })

  it('clears the secure session on sign-out', async () => {
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signOut()
    })

    expect(mocks.signOutGoogle).toHaveBeenCalled()
    expect(mocks.signOut).toHaveBeenCalled()
    expect(mocks.clearSessionStore).toHaveBeenCalled()
    expect(mocks.clearClientSession).toHaveBeenCalled()
    expect(
      mocks.clearClientSession.mock.invocationCallOrder[0],
    ).toBeGreaterThan(mocks.clearSessionStore.mock.invocationCallOrder[0])
  })

  it('signs out locally without an error when remote sign-out fails', async () => {
    mocks.signOut.mockResolvedValueOnce({ error: { message: 'network' } })
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signOut()
    })

    expect(mocks.clearSessionStore).toHaveBeenCalled()
    expect(mocks.clearClientSession).toHaveBeenCalled()
    expect(result.current.error).toBeNull()
  })

  it('signs out locally when the sign-out request throws', async () => {
    mocks.signOut.mockRejectedValueOnce(new Error('network'))
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signOut()
    })

    expect(mocks.clearSessionStore).toHaveBeenCalled()
    expect(mocks.clearClientSession).toHaveBeenCalled()
    expect(result.current.error).toBeNull()
  })

  it('stays signed in and reports it when store deletion fails', async () => {
    mocks.clearSessionStore.mockRejectedValueOnce(new Error('secure store'))
    mocks.readSessionCookie.mockReturnValue('{"session_token":{"value":"t"}}')
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signOut()
    })

    expect(mocks.clearClientSession).not.toHaveBeenCalled()
    expect(result.current.error).toEqual({ title: ERROR_SIGN_OUT_FAILED })

    await act(async () => {
      await result.current.signOut()
    })

    expect(mocks.clearSessionStore).toHaveBeenCalledTimes(2)
    expect(mocks.clearClientSession).toHaveBeenCalled()
    expect(result.current.error).toBeNull()
  })

  it('stays signed in when store deletion fails even though the store reads back blank', async () => {
    mocks.clearSessionStore.mockRejectedValueOnce(new Error('secure store'))
    mocks.readSessionCookie.mockReturnValue('{}')
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signOut()
    })

    // The delete may not have reached disk, so only a successful one counts.
    expect(mocks.clearClientSession).not.toHaveBeenCalled()
    expect(result.current.error).toEqual({ title: ERROR_SIGN_OUT_FAILED })
  })

  it('still revokes the server session when Google sign-out throws', async () => {
    mocks.signOutGoogle.mockRejectedValueOnce(new Error('offline'))
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signOut()
    })

    expect(mocks.signOut).toHaveBeenCalled()
    expect(mocks.clearSessionStore).toHaveBeenCalled()
    expect(mocks.clearClientSession).toHaveBeenCalled()
  })

  it('fails a session refresh that still reads the account as deleted', async () => {
    mocks.refetchClientSession.mockResolvedValueOnce({
      user: { id: 'user-ada', deletedAt: '2026-12-01T12:00:00.000Z' },
    })
    const { result } = await renderHook(() => useAuth())

    await expect(result.current.refreshSession()).rejects.toThrow()
  })

  it('completes a session refresh that reads the account as live', async () => {
    mocks.refetchClientSession.mockResolvedValueOnce({
      user: { id: 'user-ada', deletedAt: null },
    })
    const { result } = await renderHook(() => useAuth())

    await expect(result.current.refreshSession()).resolves.toBeUndefined()
  })

  it('writes the e2e cookie and refetches the session atom', async () => {
    process.env[E2E_USER_ENV] = E2E_USER_WITH_DATA
    mocks.refetchClientSession.mockResolvedValueOnce({
      user: { name: 'E2E Tester', email: 'e2e-user-with-data@example.com' },
    })
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signInE2E()
    })

    expect(mocks.writeE2EAuthCookie).toHaveBeenCalledWith(E2E_USER_WITH_DATA)
    expect(mocks.refetchClientSession).toHaveBeenCalled()
    expect(mocks.restoreSessionCookie).not.toHaveBeenCalled()
    expect(result.current.error).toBeNull()
  })

  it('surfaces a failed e2e get-session instead of staying silently signed out', async () => {
    process.env[E2E_USER_ENV] = E2E_USER_WITH_DATA
    mocks.refetchClientSession.mockResolvedValueOnce(null)
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signInE2E()
    })

    expect(result.current.error).toEqual({
      title: ERROR_SIGN_IN_FAILED,
      body: 'E2E get-session returned no session',
    })
    expect(mocks.restoreSessionCookie).toHaveBeenCalledWith(null)
  })

  it('restores the prior cookie when e2e get-session throws', async () => {
    process.env[E2E_USER_ENV] = E2E_USER_WITH_DATA
    mocks.readSessionCookie.mockReturnValueOnce('prior-cookie')
    mocks.refetchClientSession.mockRejectedValueOnce(new Error('network'))
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signInE2E()
    })

    expect(mocks.restoreSessionCookie).toHaveBeenCalledWith('prior-cookie')
    expect(result.current.error).toEqual({
      title: ERROR_SIGN_IN_FAILED,
      body: 'network',
    })
  })

  it('keeps the get-session error when cookie restore also fails', async () => {
    process.env[E2E_USER_ENV] = E2E_USER_WITH_DATA
    mocks.refetchClientSession.mockRejectedValueOnce(new Error('network'))
    mocks.restoreSessionCookie.mockRejectedValueOnce(new Error('secure store'))
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signInE2E()
    })

    expect(mocks.restoreSessionCookie).toHaveBeenCalled()
    expect(result.current.error).toEqual({
      title: ERROR_SIGN_IN_FAILED,
      body: 'network',
    })
  })

  it('ignores a second e2e sign-in while the first refetch is in flight', async () => {
    process.env[E2E_USER_ENV] = E2E_USER_WITH_DATA
    let release!: (value: { user: { name: string; email: string } }) => void
    mocks.refetchClientSession.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve
        }),
    )
    const { result } = await renderHook(() => useAuth())

    let first!: Promise<void>
    let second!: Promise<void>
    await act(() => {
      first = result.current.signInE2E()
      second = result.current.signInE2E()
    })

    expect(mocks.writeE2EAuthCookie).toHaveBeenCalledTimes(1)
    expect(mocks.refetchClientSession).toHaveBeenCalledTimes(1)

    await act(async () => {
      release({
        user: { name: 'E2E Tester', email: 'e2e-user-with-data@example.com' },
      })
      await first
      await second
    })

    expect(mocks.writeE2EAuthCookie).toHaveBeenCalledTimes(1)
    expect(result.current.error).toBeNull()
  })

  it('does not write a cookie when the e2e persona is unset', async () => {
    delete process.env[E2E_USER_ENV]
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signInE2E()
    })

    expect(mocks.writeE2EAuthCookie).not.toHaveBeenCalled()
    expect(mocks.refetchClientSession).not.toHaveBeenCalled()
  })

  it('asks an unverified email user to check their inbox instead of failing', async () => {
    mocks.signInEmail.mockResolvedValue({
      error: { code: 'EMAIL_NOT_VERIFIED', message: 'Email not verified' },
    })
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signInEmail(' ada@example.com ', 'pw-12345678')
    })

    expect(mocks.signInEmail).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'pw-12345678',
    })
    expect(result.current.emailSentTo).toBe('ada@example.com')
    expect(result.current.error).toBeNull()
  })

  it('says the email and password do not match', async () => {
    mocks.signInEmail.mockResolvedValue({
      error: { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid' },
    })
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signInEmail('ada@example.com', 'wrong')
    })

    expect(result.current.error).toEqual({ title: ERROR_WRONG_PASSWORD })
    expect(result.current.emailSentTo).toBeNull()

    await act(() => {
      result.current.clearError()
    })
    expect(result.current.error).toBeNull()
  })

  it('shows the check-email state after an email sign-up', async () => {
    mocks.signUpEmail.mockResolvedValue({ error: null })
    const { result } = await renderHook(() => useAuth())

    await act(async () => {
      await result.current.signUpEmail(
        ' Ada ',
        'ada@example.com',
        'pw-12345678',
      )
    })

    expect(mocks.signUpEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Ada',
        email: 'ada@example.com',
        callbackURL: `${apiBaseUrl()}/dashboard`,
      }),
    )
    expect(result.current.emailSentTo).toBe('ada@example.com')

    await act(async () => {
      result.current.clearEmailSent()
    })
    expect(result.current.emailSentTo).toBeNull()
  })
})
