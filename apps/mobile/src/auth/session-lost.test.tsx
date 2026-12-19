import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { router } from 'expo-router'
import * as SecureStore from 'expo-secure-store'
import { renderApp } from '../test/render-app'
import { App } from '../App'
import { ERROR_LOAD_EQUIPMENT } from '../equipment/copy'
import { idleEspressoApi } from '../espresso/types'
import { SIGN_OUT_TEST_ID, WELCOME_SCREEN_TEST_ID } from '../welcome'
import { sessionAtom } from './auth-client'
import { ERROR_SESSION_ENDED, ERROR_SESSION_NOT_KEPT } from './copy'
import {
  E2E_AUTH_HEADER,
  E2E_SIGN_IN,
  E2E_USER_ENV,
  E2E_USER_WITH_DATA,
} from './e2e'
import { SIGN_IN_SCREEN_TEST_ID } from './SignInScreen'
import { SESSION_COOKIE_KEY } from './session-store'

jest.mock('@trpc/client', () => {
  type MockLink = {
    url: string
    headers: () => Promise<Record<string, string>>
    fetch: (url: string, init: RequestInit) => Promise<Response>
  }
  const call = (link: MockLink) => async () => {
    const headers = await link.headers()
    const response = await link.fetch(link.url, { method: 'GET', headers })
    if (!response.ok) throw new Error(`tRPC ${response.status}`)
    return response.json()
  }
  const route = (link: MockLink): unknown =>
    new Proxy(
      {},
      {
        get: (_target, key) =>
          key === 'query' || key === 'mutate' ? call(link) : route(link),
      },
    )
  return {
    httpBatchLink: (options: MockLink) => options,
    createTRPCClient: ({ links }: { links: Array<MockLink> }) =>
      route(links[0]),
  }
})

jest.mock('@better-auth/expo/client', () => ({
  expoClient: () => ({
    id: 'expo',
    getActions: () => ({ getCookie: () => mockStoredCookieHeader() }),
  }),
}))

async function mockStoredCookieHeader() {
  const raw = await SecureStore.getItemAsync(SESSION_COOKIE_KEY)
  const jar: Record<string, { value: string }> = raw ? JSON.parse(raw) : {}
  return Object.entries(jar)
    .map(([name, { value }]) => `${name}=${value}`)
    .join('; ')
}

const mockMemory = new Map<string, string>()

type Server = 'knows-session' | 'forgot-session' | 'unreachable'
let server: Server = 'knows-session'
let refuseData = false
let holdSessionCheck = false
let sessionCheckHeld = false
let releaseSessionCheck = () => {}

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    }),
  )
}

function sessionBody(userId: string) {
  return {
    user: { id: userId, name: 'E2E Tester', email: `${userId}@example.com` },
    session: { id: `e2e-session-${userId}`, userId },
  }
}

function respond(input: RequestInfo | URL, init?: RequestInit) {
  const url =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : input.url
  if (url.includes('/api/trpc')) {
    return refuseData
      ? json(
          {
            error: {
              message: 'UNAUTHORIZED',
              code: -32001,
              data: { code: 'UNAUTHORIZED', httpStatus: 401 },
            },
          },
          401,
        )
      : json([])
  }
  if (url.includes('/get-session')) {
    if (refuseData && server === 'unreachable') {
      return Promise.reject(new TypeError('Network request failed'))
    }
    if (refuseData && server === 'forgot-session') return json(null)
    const userId = new Headers(init?.headers).get(E2E_AUTH_HEADER)?.trim()
    if (refuseData && holdSessionCheck) {
      holdSessionCheck = false
      sessionCheckHeld = true
      return new Promise<Response>((resolve) => {
        releaseSessionCheck = () => {
          resolve(
            new Response(JSON.stringify(userId ? sessionBody(userId) : null), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }),
          )
        }
      })
    }
    return json(userId ? sessionBody(userId) : null)
  }
  return json(null)
}

async function signInThenRefuseData() {
  await renderApp(<App espresso={idleEspressoApi} />)
  await waitFor(() => {
    expect(screen.getByRole('button', { name: E2E_SIGN_IN })).toBeTruthy()
  })
  await fireEvent.press(screen.getByRole('button', { name: E2E_SIGN_IN }))
  await waitFor(() => {
    expect(screen.getByTestId(WELCOME_SCREEN_TEST_ID)).toBeTruthy()
  })
  const checksBefore = sessionChecks()
  refuseData = true
  await openEquipment()
  return checksBefore
}

async function openEquipment() {
  await act(() => router.navigate('/equipment'))
}

function dataRequests() {
  return jest
    .mocked(globalThis.fetch)
    .mock.calls.filter(([input]) => String(input).includes('/api/trpc')).length
}

function sessionChecks() {
  return jest
    .mocked(globalThis.fetch)
    .mock.calls.filter(([input]) => String(input).includes('/get-session'))
    .length
}

describe('a data request refused as signed out', () => {
  const previousUser = process.env[E2E_USER_ENV]
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    mockMemory.clear()
    server = 'knows-session'
    refuseData = false
    holdSessionCheck = false
    sessionCheckHeld = false
    releaseSessionCheck = () => {}
    process.env[E2E_USER_ENV] = E2E_USER_WITH_DATA
    const atom = sessionAtom()
    atom.set({
      data: null,
      error: null,
      isPending: false,
      isRefetching: false,
      refetch: atom.get().refetch,
    })
    jest
      .mocked(SecureStore.getItem)
      .mockImplementation((key) => mockMemory.get(key) ?? null)
    jest
      .mocked(SecureStore.getItemAsync)
      .mockImplementation((key) => Promise.resolve(mockMemory.get(key) ?? null))
    jest.mocked(SecureStore.setItem).mockImplementation((key, value) => {
      mockMemory.set(key, value)
    })
    jest.mocked(SecureStore.setItemAsync).mockImplementation((key, value) => {
      mockMemory.set(key, value)
      return Promise.resolve()
    })
    jest.mocked(SecureStore.deleteItemAsync).mockImplementation((key) => {
      mockMemory.delete(key)
      return Promise.resolve()
    })
    globalThis.fetch = jest.fn(respond)
  })

  afterEach(() => {
    cleanup()
    globalThis.fetch = originalFetch
    jest
      .mocked(SecureStore.getItemAsync)
      .mockImplementation(() => Promise.resolve(null))
    jest
      .mocked(SecureStore.setItemAsync)
      .mockImplementation(() => Promise.resolve())
    jest
      .mocked(SecureStore.deleteItemAsync)
      .mockImplementation(() => Promise.resolve())
    if (previousUser === undefined) delete process.env[E2E_USER_ENV]
    else process.env[E2E_USER_ENV] = previousUser
  })

  it('signs out and says the session ended when the server has no session', async () => {
    server = 'forgot-session'
    await signInThenRefuseData()

    await waitFor(() => {
      expect(screen.getByTestId(SIGN_IN_SCREEN_TEST_ID)).toBeTruthy()
    })
    expect(screen.getByText(ERROR_SESSION_ENDED)).toBeTruthy()
    expect(mockMemory.get(SESSION_COOKIE_KEY) ?? '').not.toContain(
      E2E_USER_WITH_DATA,
    )
  }, 15_000)

  it.each<[string, () => void]>([
    ['was deleted', () => mockMemory.delete(SESSION_COOKIE_KEY)],
    ['is an empty jar', () => mockMemory.set(SESSION_COOKIE_KEY, '{}')],
  ])(
    'says the device lost the sign-in when its session cookie %s',
    async (_state, loseCookie) => {
      server = 'forgot-session'
      await renderApp(<App espresso={idleEspressoApi} />)
      await waitFor(() => {
        expect(screen.getByRole('button', { name: E2E_SIGN_IN })).toBeTruthy()
      })
      await fireEvent.press(screen.getByRole('button', { name: E2E_SIGN_IN }))
      await waitFor(() => {
        expect(screen.getByTestId(WELCOME_SCREEN_TEST_ID)).toBeTruthy()
      })
      loseCookie()
      refuseData = true
      await openEquipment()

      await waitFor(() => {
        expect(screen.getByText(ERROR_SESSION_NOT_KEPT)).toBeTruthy()
      })
      expect(screen.getByTestId(SIGN_IN_SCREEN_TEST_ID)).toBeTruthy()
    },
    15_000,
  )

  it('stays signed in and sends nothing when the session cookie cannot be read', async () => {
    await renderApp(<App espresso={idleEspressoApi} />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: E2E_SIGN_IN })).toBeTruthy()
    })
    await fireEvent.press(screen.getByRole('button', { name: E2E_SIGN_IN }))
    await waitFor(() => {
      expect(screen.getByTestId(WELCOME_SCREEN_TEST_ID)).toBeTruthy()
    })
    const readsBefore = jest.mocked(SecureStore.getItemAsync).mock.calls.length
    const dataRequestsBefore = dataRequests()
    const checksBefore = sessionChecks()
    jest
      .mocked(SecureStore.getItemAsync)
      .mockRejectedValue(new Error('keychain unavailable'))
    refuseData = true
    await openEquipment()

    expect(await screen.findByText(ERROR_LOAD_EQUIPMENT)).toBeTruthy()
    expect(
      jest.mocked(SecureStore.getItemAsync).mock.calls.length,
    ).toBeGreaterThan(readsBefore)
    expect(dataRequests()).toBe(dataRequestsBefore)
    expect(sessionChecks()).toBe(checksBefore)
    expect(screen.queryByTestId(SIGN_IN_SCREEN_TEST_ID)).toBeNull()
  }, 15_000)

  it('says nothing about a lost sign-in when the user signs out during the cleanup', async () => {
    server = 'forgot-session'
    let releaseDelete = () => {}
    jest.mocked(SecureStore.deleteItemAsync).mockImplementationOnce(
      (key) =>
        new Promise<void>((resolve) => {
          releaseDelete = () => {
            mockMemory.delete(key)
            resolve()
          }
        }),
    )
    await signInThenRefuseData()
    await waitFor(() => {
      expect(jest.mocked(SecureStore.deleteItemAsync)).toHaveBeenCalled()
    })
    await act(() => router.navigate('/account'))
    await fireEvent.press(await screen.findByTestId(SIGN_OUT_TEST_ID))
    await act(() => {
      releaseDelete()
    })
    await waitFor(() => {
      expect(screen.getByTestId(SIGN_IN_SCREEN_TEST_ID)).toBeTruthy()
    })

    await expect(
      screen.findByText(ERROR_SESSION_ENDED, {}, { timeout: 500 }),
    ).rejects.toThrow()
  }, 15_000)

  it('keeps a new sign-in when the cleanup finishes after it', async () => {
    server = 'forgot-session'
    let releaseDelete = () => {}
    jest.mocked(SecureStore.deleteItemAsync).mockImplementationOnce(
      (key) =>
        new Promise<void>((resolve) => {
          releaseDelete = () => {
            mockMemory.delete(key)
            resolve()
          }
        }),
    )
    await signInThenRefuseData()
    await waitFor(() => {
      expect(jest.mocked(SecureStore.deleteItemAsync)).toHaveBeenCalled()
    })
    await act(() => router.navigate('/account'))
    await fireEvent.press(await screen.findByTestId(SIGN_OUT_TEST_ID))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: E2E_SIGN_IN })).toBeTruthy()
    })
    server = 'knows-session'
    refuseData = false
    await fireEvent.press(screen.getByRole('button', { name: E2E_SIGN_IN }))
    await act(() => {
      releaseDelete()
    })

    await waitFor(() => {
      expect(screen.getByTestId(WELCOME_SCREEN_TEST_ID)).toBeTruthy()
    })
    expect(mockMemory.get(SESSION_COOKIE_KEY)).toContain(E2E_USER_WITH_DATA)
  }, 15_000)

  it('keeps a new sign-in when one delete fails while the cookie delete is slow', async () => {
    server = 'forgot-session'
    let releaseCookieDelete = () => {}
    jest
      .mocked(SecureStore.deleteItemAsync)
      .mockImplementationOnce(
        (key) =>
          new Promise<void>((resolve) => {
            releaseCookieDelete = () => {
              mockMemory.delete(key)
              resolve()
            }
          }),
      )
      .mockImplementationOnce(() =>
        Promise.reject(new Error('keychain unavailable')),
      )
    const deletesBefore = jest.mocked(SecureStore.deleteItemAsync).mock.calls
      .length
    await signInThenRefuseData()
    await waitFor(() => {
      expect(jest.mocked(SecureStore.deleteItemAsync).mock.calls.length).toBe(
        deletesBefore + 2,
      )
    })
    await expect(
      screen.findByRole('button', { name: E2E_SIGN_IN }, { timeout: 500 }),
    ).rejects.toThrow()
    await act(() => {
      releaseCookieDelete()
    })
    server = 'knows-session'
    refuseData = false
    await fireEvent.press(
      await screen.findByRole('button', { name: E2E_SIGN_IN }),
    )

    await waitFor(() => {
      expect(screen.getByTestId(WELCOME_SCREEN_TEST_ID)).toBeTruthy()
    })
    expect(mockMemory.get(SESSION_COOKIE_KEY)).toContain(E2E_USER_WITH_DATA)
  }, 15_000)

  it('still signs out and says why when the stored session cannot be deleted', async () => {
    server = 'forgot-session'
    jest
      .mocked(SecureStore.deleteItemAsync)
      .mockRejectedValue(new Error('keychain unavailable'))
    await signInThenRefuseData()

    await waitFor(() => {
      expect(screen.getByTestId(SIGN_IN_SCREEN_TEST_ID)).toBeTruthy()
    })
    expect(screen.getByText(ERROR_SESSION_ENDED)).toBeTruthy()
  }, 15_000)

  it('says nothing about a lost sign-in when the user signs out during the check', async () => {
    holdSessionCheck = true
    await signInThenRefuseData()
    await waitFor(() => {
      expect(sessionCheckHeld).toBe(true)
    })
    await act(() => router.navigate('/account'))
    await fireEvent.press(await screen.findByTestId(SIGN_OUT_TEST_ID))
    await waitFor(() => {
      expect(screen.getByTestId(SIGN_IN_SCREEN_TEST_ID)).toBeTruthy()
    })

    await act(() => {
      releaseSessionCheck()
    })

    await expect(
      screen.findByText(ERROR_SESSION_ENDED, {}, { timeout: 500 }),
    ).rejects.toThrow()
    expect(screen.queryByText(ERROR_SESSION_NOT_KEPT)).toBeNull()
  }, 15_000)

  it.each<Server>(['knows-session', 'unreachable'])(
    'stays signed in when the session check finds the server %s',
    async (state) => {
      server = state
      const checksBefore = await signInThenRefuseData()

      await waitFor(() => {
        expect(sessionChecks()).toBeGreaterThan(checksBefore)
      })
      expect(screen.queryByTestId(SIGN_IN_SCREEN_TEST_ID)).toBeNull()
      expect(mockMemory.get(SESSION_COOKIE_KEY)).toContain(E2E_USER_WITH_DATA)
    },
    15_000,
  )
})
