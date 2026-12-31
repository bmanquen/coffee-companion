import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { seedBrewSetup } from '@/test/brew-setup'
import { createTestProviders } from '@/test/providers'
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

function renderEmptyState(setup: Parameters<typeof seedBrewSetup>[2]) {
  const { queryClient, trpc, Wrapper } = createTestProviders()
  seedBrewSetup(queryClient, trpc, setup)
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
})
