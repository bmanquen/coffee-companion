import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestProviders } from '@/test/providers'
import { trpcSuccess } from '@/test/trpc-response'
import { makeAeropressBrew, makeRecentCoffee } from '@/test/factories'
import { AeropressBrewsSection } from './aeropress-brews-section'
import type * as ReactRouter from '@tanstack/react-router'

const mocks = vi.hoisted(() => ({ track: vi.fn() }))

vi.mock('@/lib/analytics', () => ({ track: mocks.track }))

beforeEach(() => mocks.track.mockClear())

// Link needs router context; swap it for a plain anchor for unit rendering.
// Resolve `params` into `to` (e.g. /aeropress/$brewId/edit -> /aeropress/a1/edit)
// so tests can assert the real navigation target.
vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactRouter>()
  return {
    ...actual,
    Link: ({
      to,
      params,
      children,
      ...props
    }: {
      to: string
      params?: Record<string, string>
      children: React.ReactNode
    }) => {
      const href = params
        ? Object.entries(params).reduce(
            (acc, [key, value]) => acc.replace(`$${key}`, value),
            to,
          )
        : to
      return (
        <a href={href} {...props}>
          {children}
        </a>
      )
    },
  }
})

describe('AeropressBrewsSection', () => {
  it('shows the empty state when there are no brews', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    expect(screen.getByText(/No aeropress brews yet/i)).toBeTruthy()
  })

  it('renders each brew with its method and water', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({
        id: 'a1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        coffeeId: 'c1',
        water: '220',
      }),
    ])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('Ethiopia Guji')).toBeTruthy()
    expect(table.getByText('Standard')).toBeTruthy()
    expect(table.getByText('220g')).toBeTruthy()
  })

  it('renders the recipe columns', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({
        id: 'a1',
        dose: '15',
        water: '220',
        steepTime: 90,
        grindSetting: '18',
      }),
    ])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('15g')).toBeTruthy() // dose
    expect(table.getByText('220g')).toBeTruthy() // water
    expect(table.getByText('1:14.67')).toBeTruthy()
    expect(table.getByText('Ratio')).toBeTruthy()
    expect(
      within(table.getByText('220g').closest('td')!).queryByText('1:14.67'),
    ).toBeNull()
    expect(table.getByText('1m 30s')).toBeTruthy() // steep
    expect(table.getByText('18')).toBeTruthy() // grind setting
  })

  it('formats steep time as minutes and seconds on the table and card', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({
        id: 'a1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        coffeeId: 'c1',
        steepTime: 90,
      }),
      makeAeropressBrew({
        id: 'a2',
        coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
        coffeeId: 'c2',
        steepTime: 120,
      }),
      makeAeropressBrew({
        id: 'a3',
        coffee: makeRecentCoffee({ id: 'c3', name: 'Kenya AA' }),
        coffeeId: 'c3',
        steepTime: 45,
      }),
      makeAeropressBrew({
        id: 'a4',
        coffee: makeRecentCoffee({ id: 'c4', name: 'Brazil Cerrado' }),
        coffeeId: 'c4',
        steepTime: null,
      }),
    ])

    const { container } = render(<AeropressBrewsSection picker={null} />, {
      wrapper: Wrapper,
    })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('1m 30s')).toBeTruthy()
    expect(table.getByText('2m')).toBeTruthy()
    expect(table.getByText('45s')).toBeTruthy()
    expect(
      within(table.getByText('Brazil Cerrado').closest('tr')!).getByText('-'),
    ).toBeTruthy()

    // The card summary uses the same formatter; scope to the mobile layout
    // so we don't match the desktop table jsdom also renders.
    const cards = container.querySelector<HTMLElement>('.lg\\:hidden')!
    expect(within(cards).getByText('1m 30s')).toBeTruthy()
    expect(within(cards).getByText('2m')).toBeTruthy()
    expect(within(cards).getByText('45s')).toBeTruthy()
    const noneCard = within(cards)
      .getByText('Brazil Cerrado')
      .closest<HTMLElement>('.rounded-lg')!
    const steepStat = within(noneCard)
      .getByText('Steep')
      .closest<HTMLElement>('div')!
    expect(within(steepStat).getByText('-')).toBeTruthy()
  })

  it('falls back to a dash for missing recipe values', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({
        id: 'a1',
        dose: null,
        water: null,
        steepTime: null,
        grindSetting: null,
        notes: null,
      }),
    ])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    // Empty grind/dose/water/steep summary columns render as "-"; empty notes
    // show the "No notes..." placeholder in the expander (BrewDetails).
    expect(table.getAllByText('-').length).toBeGreaterThanOrEqual(4)
    expect(table.getByText('No notes...')).toBeTruthy()
  })

  it('highlights the dialed-in row and not the others', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({
        id: 'a1',
        isDialedIn: true,
        coffeeId: 'c1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      }),
      makeAeropressBrew({
        id: 'a2',
        isDialedIn: false,
        coffeeId: 'c2',
        coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
      }),
    ])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    const dialedRow = table.getByText('Ethiopia Guji').closest('tr')!
    const otherRow = table.getByText('Colombia Huila').closest('tr')!
    expect(dialedRow.className).toContain('bg-primary')
    expect(otherRow.className).not.toContain('bg-primary')
  })

  it('links each row to its edit page and the header to the new-brew form', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({ id: 'a1' }),
    ])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    // The edit control is an icon button wrapped in a Link; walk to the anchor.
    const editAnchor = table
      .getByRole('button', { name: 'Edit brew' })
      .closest('a')
    expect(editAnchor?.getAttribute('href')).toBe('/aeropress/a1/edit')
    // Header action links to the log form.
    const logAnchor = screen
      .getByRole('button', { name: 'Log Brew' })
      .closest('a')
    expect(logAnchor?.getAttribute('href')).toBe('/aeropress/new')
  })

  it('filters brews by the free-text filter', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({
        id: 'a1',
        coffeeId: 'c1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      }),
      makeAeropressBrew({
        id: 'a2',
        coffeeId: 'c2',
        coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
      }),
    ])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('Ethiopia Guji')).toBeTruthy()
    expect(table.getByText('Colombia Huila')).toBeTruthy()

    fireEvent.change(screen.getByPlaceholderText('Filter brews...'), {
      target: { value: 'Huila' },
    })

    expect(table.queryByText('Ethiopia Guji')).toBeNull()
    expect(table.getByText('Colombia Huila')).toBeTruthy()
  })

  // Search is the same on every Plan: notes and gear match too, not only the
  // columns in the row.
  it('also matches notes, grinder and device in the free-text filter', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    const base = makeAeropressBrew()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({
        id: 'b1',
        coffeeId: 'c1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        notes: 'Jasmine and bergamot',
        grinder: { ...base.grinder!, name: 'Comandante' },
        brewingDevice: { ...base.brewingDevice!, name: 'Origami' },
        steepTime: 165,
      }),
      makeAeropressBrew({
        id: 'b2',
        coffeeId: 'c2',
        coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
        notes: 'Chocolate',
        steepTime: 200,
      }),
    ])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    const search = (value: string) =>
      fireEvent.change(screen.getByPlaceholderText('Filter brews...'), {
        target: { value },
      })

    for (const term of ['jasmine', 'COMANDANTE', 'origami']) {
      search(term)
      expect(table.getByText('Ethiopia Guji')).toBeTruthy()
      expect(table.queryByText('Colombia Huila')).toBeNull()
    }

    // The time column shows 2m 45s, so that is what a reader types.
    search('2m 45s')
    expect(table.getByText('Ethiopia Guji')).toBeTruthy()
    expect(table.queryByText('Colombia Huila')).toBeNull()

    search('')
    expect(table.getByText('Ethiopia Guji')).toBeTruthy()
    expect(table.getByText('Colombia Huila')).toBeTruthy()
  })

  it('reflects each brew’s dialed-in state on the crosshair toggle', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({
        id: 'a1',
        isDialedIn: true,
        coffeeId: 'c1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      }),
      makeAeropressBrew({
        id: 'a2',
        isDialedIn: false,
        coffeeId: 'c2',
        coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
      }),
    ])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    const dialed = table.getByRole('button', {
      name: 'Dialed in Ethiopia Guji — clear',
    })
    expect(dialed.getAttribute('aria-pressed')).toBe('true')
    const notDialed = table.getByRole('button', {
      name: 'Mark Colombia Huila as dialed in',
    })
    expect(notDialed.getAttribute('aria-pressed')).toBe('false')
  })

  it('opens a delete confirmation dialog naming the coffee', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({
        id: 'a1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      }),
    ])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    fireEvent.click(table.getByRole('button', { name: 'Delete brew' }))

    const dialog = within(screen.getByRole('dialog'))
    expect(
      dialog.getByText(/Are you sure you want to delete this brew/i),
    ).toBeTruthy()
    expect(dialog.getByText(/Ethiopia Guji/)).toBeTruthy()
    expect(dialog.getByRole('button', { name: 'Delete' })).toBeTruthy()
  })

  it('fires dialedInBrew.set when toggled on', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(trpcSuccess())
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
        makeAeropressBrew({
          id: 'a1',
          isDialedIn: false,
          coffeeId: 'c1',
          methodId: 'm1',
          coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        }),
      ])

      render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })
      const table = within(screen.getByRole('table'))
      fireEvent.click(
        table.getByRole('button', {
          name: 'Mark Ethiopia Guji as dialed in',
        }),
      )

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
      const [url, init] = fetchSpy.mock.calls[0]
      expect(String(url)).toContain('dialedInBrew.set')
      const body = String(init?.body ?? '')
      expect(body).toContain('a1')
      await waitFor(() =>
        expect(mocks.track).toHaveBeenCalledWith('brew_dialed_in', {
          method: 'aeropress',
        }),
      )
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('fires dialedInBrew.unset when toggled off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(trpcSuccess())
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
        makeAeropressBrew({
          id: 'a1',
          isDialedIn: true,
          coffeeId: 'c1',
          methodId: 'm1',
          coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        }),
      ])

      render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })
      const table = within(screen.getByRole('table'))
      fireEvent.click(
        table.getByRole('button', {
          name: 'Dialed in Ethiopia Guji — clear',
        }),
      )

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
      const [url, init] = fetchSpy.mock.calls[0]
      expect(String(url)).toContain('dialedInBrew.unset')
      const body = String(init?.body ?? '')
      expect(body).toContain('a1')
      await waitFor(() => expect(queryClient.isMutating()).toBe(0))
      expect(mocks.track).not.toHaveBeenCalled()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('deletes the brew when the confirmation dialog is confirmed', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('[]', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
        makeAeropressBrew({ id: 'a1' }),
      ])

      render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })
      const table = within(screen.getByRole('table'))
      fireEvent.click(table.getByRole('button', { name: 'Delete brew' }))
      const dialog = within(screen.getByRole('dialog'))
      fireEvent.click(dialog.getByRole('button', { name: 'Delete' }))

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
      const [url, init] = fetchSpy.mock.calls[0]
      expect(String(url)).toContain('aeropressBrew.delete')
      expect(String(init?.body ?? '')).toContain('a1')
    } finally {
      fetchSpy.mockRestore()
    }
  })

  // The detail region for a row: its sibling sub-row's animating grid-rows wrap
  // (grid-rows-[1fr] open, grid-rows-[0fr] collapsed). Always in the DOM.
  const detailRegionFor = (name: string): HTMLElement => {
    const dataRow = within(screen.getByRole('table'))
      .getByText(name)
      .closest('tr')!
    return dataRow.nextElementSibling!.querySelector<HTMLElement>(
      '[class*="grid-rows-"]',
    )!
  }

  it('expands a desktop row on click to reveal the brew detail', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({
        id: 'a1',
        coffeeId: 'c1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        notes: 'tasted clean',
      }),
    ])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    const row = within(screen.getByRole('table'))
      .getByText('Ethiopia Guji')
      .closest('tr')!
    const region = detailRegionFor('Ethiopia Guji')
    expect(region.className).toContain('grid-rows-[0fr]')

    fireEvent.click(row)

    expect(region.className).toContain('grid-rows-[1fr]')
    const detail = within(region)
    expect(detail.getByText('Grinder')).toBeTruthy()
    expect(detail.getByText('Device')).toBeTruthy()
    expect(detail.getByText('Days off roast')).toBeTruthy()
    expect(detail.getByText('tasted clean')).toBeTruthy()
    // AeroPress has no water temp — no method-specific expander field.
    expect(detail.queryByText('Water temp')).toBeNull()

    fireEvent.click(row)
    expect(region.className).toContain('grid-rows-[0fr]')
  })

  it('keeps only one desktop row expanded at a time (accordion)', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
      makeAeropressBrew({
        id: 'a1',
        coffeeId: 'c1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      }),
      makeAeropressBrew({
        id: 'a2',
        coffeeId: 'c2',
        coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
      }),
    ])

    render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    const row1 = table.getByText('Ethiopia Guji').closest('tr')!
    const row2 = table.getByText('Colombia Huila').closest('tr')!
    const region1 = detailRegionFor('Ethiopia Guji')
    const region2 = detailRegionFor('Colombia Huila')

    fireEvent.click(row1)
    expect(region1.className).toContain('grid-rows-[1fr]')

    fireEvent.click(row2)
    expect(region2.className).toContain('grid-rows-[1fr]')
    expect(region1.className).toContain('grid-rows-[0fr]')
  })

  it('does not expand the row when a control is activated', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('[]', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      queryClient.setQueryData(trpc.aeropressBrew.getAll.queryKey(), [
        makeAeropressBrew({
          id: 'a1',
          isDialedIn: false,
          coffeeId: 'c1',
          coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        }),
      ])

      render(<AeropressBrewsSection picker={null} />, { wrapper: Wrapper })

      const table = within(screen.getByRole('table'))
      const region = detailRegionFor('Ethiopia Guji')

      // Dialed-in toggle, Edit link, and Delete trigger all sit in cardHideLabel
      // control cells, whose clicks are stopped from bubbling to the row toggle.
      fireEvent.click(
        table.getByRole('button', {
          name: 'Mark Ethiopia Guji as dialed in',
        }),
      )
      expect(region.className).toContain('grid-rows-[0fr]')

      fireEvent.click(table.getByRole('button', { name: 'Edit brew' }))
      expect(region.className).toContain('grid-rows-[0fr]')

      fireEvent.click(table.getByRole('button', { name: 'Delete brew' }))
      expect(region.className).toContain('grid-rows-[0fr]')
    } finally {
      fetchSpy.mockRestore()
    }
  })
})
