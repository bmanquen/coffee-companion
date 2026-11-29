import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { planLimits } from '@coffee-companion/api/lib/plan'
import { setAnalyticsClient } from '@/lib/analytics'
import { createTestProviders } from '@/test/providers'
import { AuthenticatedLayout } from './_authenticated'
import type * as ReactRouter from '@tanstack/react-router'

const mocks = vi.hoisted(() => ({
  identify: vi.fn(),
  setSentryUser: vi.fn(),
  toast: vi.fn(),
}))

vi.mock('sonner', () => ({ toast: mocks.toast }))

vi.mock('@/lib/sentry-client', () => ({
  setSentryUser: mocks.setSentryUser,
}))

vi.mock('@/components/BottomNav', () => ({ default: () => null }))
vi.mock('@/components/MobileHeader', () => ({ default: () => null }))
vi.mock('@/components/Navigation', () => ({ default: () => null }))

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactRouter>()
  return {
    ...actual,
    createFileRoute: () => (opts: Record<string, unknown>) => ({
      ...opts,
      useRouteContext: () => ({
        session: { user: { id: 'user_123' } },
      }),
    }),
    Outlet: () => null,
    useLocation: () => '/coffees',
  }
})

function renderLayout() {
  const providers = createTestProviders()
  const client = {
    capture: vi.fn(),
    identify: mocks.identify,
    reset: vi.fn(),
  }
  setAnalyticsClient(client)
  return { ...providers, client }
}

describe('AuthenticatedLayout identify-on-boot', () => {
  beforeEach(() => {
    mocks.identify.mockClear()
    mocks.setSentryUser.mockReturnValue(Promise.resolve())
  })

  afterEach(() => {
    setAnalyticsClient(undefined)
  })

  it('identifies the account while plan.current is pending', () => {
    const { queryClient, trpc, Wrapper } = renderLayout()
    void queryClient.prefetchQuery({
      queryKey: trpc.plan.current.queryKey(),
      queryFn: () => new Promise(() => {}),
    })

    render(<AuthenticatedLayout />, { wrapper: Wrapper })

    expect(mocks.identify).toHaveBeenCalledWith('user_123', undefined)
  })

  it('identifies the account when plan.current has failed', async () => {
    const { queryClient, trpc, Wrapper } = renderLayout()
    await queryClient
      .fetchQuery({
        queryKey: trpc.plan.current.queryKey(),
        queryFn: () => Promise.reject(new Error('plan.current failed')),
      })
      .catch(() => {})

    render(<AuthenticatedLayout />, { wrapper: Wrapper })

    expect(mocks.identify).toHaveBeenCalledWith('user_123', undefined)
  })

  it('attaches the plan once plan.current resolves', () => {
    const { queryClient, trpc, Wrapper } = renderLayout()
    queryClient.setQueryData(trpc.plan.current.queryKey(), {
      plan: 'pro',
      limits: planLimits.pro,
      renewalFailing: false,
      subscription: null,
      grant: null,
      endedGrant: null,
    })

    render(<AuthenticatedLayout />, { wrapper: Wrapper })

    expect(mocks.identify).toHaveBeenCalledWith('user_123', { plan: 'pro' })
  })
})

describe('AuthenticatedLayout first Seal toast', () => {
  const SEAL_TOAST = [
    'A Coffee moved off your Shelf',
    {
      description:
        'Your Shelf keeps your 5 most-recently-brewed Coffees. Older history Seals; you can still brew and log.',
      classNames: { title: 'font-semibold!' },
    },
  ]
  const free = {
    plan: 'free' as const,
    limits: planLimits.free,
    renewalFailing: false,
    subscription: null,
    grant: null,
    endedGrant: null,
  }

  beforeEach(() => {
    mocks.toast.mockClear()
    mocks.setSentryUser.mockReturnValue(Promise.resolve())
    localStorage.clear()
  })

  afterEach(() => {
    setAnalyticsClient(undefined)
  })

  const renderWithShelf = (shelf: {
    size: number
    coffeeIds: Array<string>
    total: number
  }) => {
    const { queryClient, trpc, Wrapper } = renderLayout()
    queryClient.setQueryData(trpc.plan.current.queryKey(), free)
    queryClient.setQueryData(trpc.coffee.shelf.queryKey(), shelf)
    return render(<AuthenticatedLayout />, { wrapper: Wrapper })
  }

  it('says once that a Coffee fell off the Shelf and logging continues', async () => {
    const shelf = { size: 5, coffeeIds: ['a', 'b', 'c', 'd', 'e'], total: 6 }
    renderWithShelf(shelf).unmount()
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(...SEAL_TOAST))

    renderWithShelf(shelf)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(mocks.toast).toHaveBeenCalledTimes(1)
  })

  it('says nothing while every Coffee is on the Shelf', async () => {
    renderWithShelf({ size: 5, coffeeIds: ['a', 'b', 'c', 'd', 'e'], total: 5 })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(mocks.toast).not.toHaveBeenCalled()
  })

  it('still says it when the browser refuses storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    try {
      renderWithShelf({
        size: 5,
        coffeeIds: ['a', 'b', 'c', 'd', 'e'],
        total: 6,
      })
      await waitFor(() =>
        expect(mocks.toast).toHaveBeenCalledWith(...SEAL_TOAST),
      )
    } finally {
      vi.restoreAllMocks()
    }
  })
})
