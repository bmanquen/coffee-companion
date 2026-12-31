import { createMemoryHistory, createRouter } from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'
import { routeTree } from '@/routeTree.gen'
import { seedBrewSetup } from '@/test/brew-setup'
import { createTestProviders } from '@/test/providers'
import type { LinkProps } from '@tanstack/react-router'

vi.mock('@/lib/request-headers', () => ({
  getForwardedHeaders: async () => ({}),
}))

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    getSession: async () => ({ data: { user: { id: 'u1' } } }),
  },
}))

const LOG_ROUTES = [
  '/espresso/new',
  '/pourover/new',
  '/frenchpress/new',
  '/aeropress/new',
  '/cold-brew/new',
] satisfies Array<NonNullable<LinkProps['to']>>

describe.each(LOG_ROUTES)('the %s log route', (path) => {
  it('checks setup again when opened after a preload, so a grinder deleted since then sends it to Add Grinder', async () => {
    const { queryClient, trpc } = createTestProviders()
    seedBrewSetup(queryClient, trpc)
    for (const key of [
      trpc.pouroverMethod.list.queryKey(),
      trpc.frenchpressMethod.list.queryKey(),
      trpc.aeropressMethod.list.queryKey(),
      trpc.pouroverBrew.getAll.queryKey(),
      trpc.frenchpressBrew.getAll.queryKey(),
      trpc.aeropressBrew.getAll.queryKey(),
      trpc.coldBrewBrew.getAll.queryKey(),
    ]) {
      queryClient.setQueryData(key, [])
    }
    const router = createRouter({
      routeTree,
      context: { queryClient, trpc },
      history: createMemoryHistory({ initialEntries: ['/support'] }),
      defaultPreload: 'intent',
    })
    await router.load()

    await router.preloadRoute({ to: path })
    queryClient.setQueryData(trpc.grinder.list.queryKey(), [])
    await router.navigate({ to: path })

    expect(router.state.location.pathname).toBe('/equipment/grinders/new')
  })
})
