import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { seedBrewSetup } from '@/test/brew-setup'
import { makeGrinder } from '@/test/factories'
import { createTestProviders } from '@/test/providers'
import { trpcSuccess } from '@/test/trpc-response'
import { BrewsEmptyState } from './brews-empty-state'
import type * as ReactRouter from '@tanstack/react-router'

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactRouter>()
  return {
    ...actual,
    Link: ({
      to,
      search,
      children,
      ...props
    }: {
      to: string
      search?: Record<string, string>
      children: React.ReactNode
    }) => (
      <a
        href={search ? `${to}?${new URLSearchParams(search).toString()}` : to}
        {...props}
      >
        {children}
      </a>
    ),
  }
})

function renderEmptyState(
  setup: Parameters<typeof seedBrewSetup>[2],
  { grindersLoaded = true } = {},
) {
  const { queryClient, trpc, Wrapper } = createTestProviders()
  seedBrewSetup(queryClient, trpc, setup)
  if (!grindersLoaded) {
    queryClient.removeQueries(trpc.grinder.list.queryFilter())
  }
  render(
    <BrewsEmptyState
      method="coldbrew"
      message="No cold brews yet."
      to="/cold-brew/new"
      linkLabel="Log your first brew"
    />,
    { wrapper: Wrapper },
  )
}

describe('BrewsEmptyState', () => {
  it('renders the message and a link to the new-brew form once the account is set up', () => {
    renderEmptyState({})

    expect(screen.getByText(/No cold brews yet/i)).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Log your first brew' })
    expect(link.getAttribute('href')).toBe('/cold-brew/new')
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it("lists the missing setup steps, linking each to its form with this method's device type", () => {
    renderEmptyState({ coffees: [], deviceTypes: ['Espresso'] })

    const checklist = within(screen.getByRole('region'))
    expect(screen.queryByText(/No cold brews yet/i)).toBeNull()
    expect(
      checklist
        .getByRole('link', { name: 'Add a coffee' })
        .getAttribute('href'),
    ).toBe('/coffees/new?from=setup')
    expect(checklist.queryByRole('link', { name: /grinder/ })).toBeNull()
    expect(checklist.getByText('Add a grinder')).toBeTruthy()
    expect(
      checklist
        .getByRole('link', { name: 'Add a cold brew maker' })
        .getAttribute('href'),
    ).toBe('/equipment/brewing-devices/new?from=setup&type=Cold+Brew')
  })

  it('shows neither the message nor the checklist while a setup list is still loading', () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockReturnValue(new Promise(() => {}))
    try {
      renderEmptyState({}, { grindersLoaded: false })

      expect(screen.queryByText(/No cold brews yet/i)).toBeNull()
      expect(screen.queryByRole('region')).toBeNull()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('offers a retry instead of the ready message when a setup list fails to load', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('offline'))
    try {
      renderEmptyState({}, { grindersLoaded: false })

      expect((await screen.findByRole('alert')).textContent).toContain(
        "We couldn't load your coffees and gear.",
      )
      expect(screen.queryByText(/No cold brews yet/i)).toBeNull()

      fetchSpy.mockResolvedValue(trpcSuccess([makeGrinder()]))
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

      expect(await screen.findByText(/No cold brews yet/i)).toBeTruthy()
      expect(screen.queryByRole('alert')).toBeNull()
    } finally {
      fetchSpy.mockRestore()
    }
  })
})
