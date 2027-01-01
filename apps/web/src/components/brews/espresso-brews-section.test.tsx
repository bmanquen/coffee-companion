import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ESPRESSO_COFFEES_LOAD_FAILED,
  ESPRESSO_LOADING_SHOTS,
  ESPRESSO_LOAD_FAILED,
  ESPRESSO_SHOT_FILTER_DEBOUNCE_MS,
  ESPRESSO_SHOT_PAGE_SIZE,
  ESPRESSO_SHOT_Q_MAX,
  espressoShotInfiniteOptions,
} from '@/hooks/use-espresso-shot-pages'
import { cardList } from '@/test/card-list'
import {
  coffeesFromShots,
  espressoShotCursor,
  espressoShotFixtureId,
  seedCoffees,
  seedEspressoShotPage,
} from '@/test/espresso-shots'
import {
  makeCoffee,
  makeRecentCoffee,
  makeRecentShot,
} from '@/test/factories'
import { seedBrewSetup } from '@/test/brew-setup'
import { createTestProviders } from '@/test/providers'
import { trpcBatchSuccess, trpcSuccess } from '@/test/trpc-response'
import { EspressoBrewsSection } from './espresso-brews-section'
import type * as ReactRouter from '@tanstack/react-router'

const mocks = vi.hoisted(() => ({ track: vi.fn() }))

vi.mock('@/lib/analytics', () => ({ track: mocks.track }))

vi.mock('@/components/ui/command', () => ({
  Command: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CommandList: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CommandGroup: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CommandEmpty: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CommandInput: ({ placeholder }: { placeholder?: string }) => (
    <input placeholder={placeholder} />
  ),
  CommandItem: ({
    children,
    onSelect,
  }: {
    children: React.ReactNode
    onSelect?: () => void
  }) => (
    <div role="option" onClick={() => onSelect?.()}>
      {children}
    </div>
  ),
}))

const LOAD_MORE_DURING_FILTER_TIMEOUT_MS = 15_000
const FILTER_SETTLE_TIMEOUT_MS = ESPRESSO_SHOT_FILTER_DEBOUNCE_MS + 5_000

beforeEach(() => mocks.track.mockClear())

afterEach(() => {
  vi.restoreAllMocks()
})

function seedLog(
  queryClient: ReturnType<typeof createTestProviders>['queryClient'],
  trpc: ReturnType<typeof createTestProviders>['trpc'],
  shots: Array<ReturnType<typeof makeRecentShot>>,
  total = shots.length,
  extra: {
    cursor?: ReturnType<typeof espressoShotCursor>
    coffees?: Array<ReturnType<typeof makeCoffee>>
    filters?: { coffeeId?: string; q?: string }
  } = {},
) {
  seedEspressoShotPage(
    queryClient,
    trpc,
    shots,
    total,
    extra.cursor,
    extra.filters,
  )
  if (!extra.cursor && !extra.filters) {
    seedCoffees(queryClient, trpc, extra.coffees ?? coffeesFromShots(shots))
  }
}

function trpcCallText(input: unknown, init?: unknown) {
  const body = String(
    typeof init === 'object' && init !== null && 'body' in init
      ? init.body
      : '',
  )
  return `${String(input)}\n${body}`
}

function isEspressoCursorRequest(input: unknown, init?: unknown) {
  return /"cursor"\s*:/.test(decodeURIComponent(trpcCallText(input, init)))
}

// Link needs router context; swap it for a plain anchor for unit rendering.
// Resolve `params` into `to` (e.g. /espresso/$shotId/edit -> /espresso/s1/edit)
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

describe('EspressoBrewsSection', () => {
  it('shows the empty state when there are no shots', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [])
    seedBrewSetup(queryClient, trpc)

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    expect(screen.getByText(/No espresso shots yet/i)).toBeTruthy()
  })

  it('shows loading instead of the empty state while the first page is pending', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedCoffees(queryClient, trpc, [])
    void queryClient.prefetchInfiniteQuery({
      ...espressoShotInfiniteOptions(trpc),
      queryFn: () => new Promise<never>(() => {}),
    })

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.getByText(ESPRESSO_LOADING_SHOTS)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'All coffees' })).toBeTruthy()
    expect(screen.getByPlaceholderText('Filter shots...')).toBeTruthy()
    expect(screen.queryByText(/No espresso shots yet/i)).toBeNull()
  })

  it('retries a failed coffee-library load without hiding shots', async () => {
    const coffees = [
      makeCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
    ]
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce(trpcSuccess(coffees))
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      seedEspressoShotPage(queryClient, trpc, [makeRecentShot({ id: 's1' })])

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      expect(await screen.findByText(ESPRESSO_COFFEES_LOAD_FAILED)).toBeTruthy()
      expect(
        within(screen.getByRole('table')).getByText('Ethiopia Guji'),
      ).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'All coffees' })).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(
        await screen.findByRole('button', { name: 'All coffees' }),
      ).toBeTruthy()
      expect(screen.queryByText(ESPRESSO_COFFEES_LOAD_FAILED)).toBeNull()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('offers a coffee-library retry while cached coffees stay pickable', async () => {
    const coffees = [makeCoffee({ id: 'c1', name: 'Ethiopia Guji' })]
    let coffeeLoads = 0
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input) => {
        if (String(input).includes('coffee.getAll')) {
          coffeeLoads += 1
          if (coffeeLoads === 1) {
            return Promise.reject(new Error('Network request failed'))
          }
          return Promise.resolve(trpcSuccess(coffees))
        }
        return Promise.reject(new Error('Network request failed'))
      })
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      const guji = makeRecentShot({
        id: 's1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      })
      seedLog(queryClient, trpc, [guji])
      // So picking the coffee reads no shots.
      seedLog(queryClient, trpc, [guji], 1, { filters: { coffeeId: 'c1' } })
      seedCoffees(queryClient, trpc, coffees)

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      await act(() =>
        queryClient.invalidateQueries(trpc.coffee.getAll.queryFilter()),
      )
      const coffeeError = await screen.findByText(ESPRESSO_COFFEES_LOAD_FAILED)
      // The cached coffee is still offered and can be picked.
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'All coffees' }))
      })
      await act(async () => {
        fireEvent.click(screen.getByRole('option', { name: 'Ethiopia Guji' }))
      })
      expect(screen.getByRole('button', { name: 'Ethiopia Guji' })).toBeTruthy()
      expect(screen.getByText(ESPRESSO_COFFEES_LOAD_FAILED)).toBeTruthy()

      fireEvent.click(
        within(coffeeError.parentElement!).getByRole('button', {
          name: 'Try again',
        }),
      )
      await waitFor(() =>
        expect(screen.queryByText(ESPRESSO_COFFEES_LOAD_FAILED)).toBeNull(),
      )
      expect(coffeeLoads).toBe(2)
      expect(screen.getByRole('button', { name: 'Ethiopia Guji' })).toBeTruthy()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('shows a retry instead of the empty state when the first page fails', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValue(
        trpcSuccess({ items: [], total: 0, nextCursor: null }),
      )
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      seedCoffees(queryClient, trpc, [])
      seedBrewSetup(queryClient, trpc)

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

      expect(await screen.findByText(ESPRESSO_LOAD_FAILED)).toBeTruthy()
      expect(screen.getByRole('button', { name: 'All coffees' })).toBeTruthy()
      expect(screen.getByPlaceholderText('Filter shots...')).toBeTruthy()
      expect(screen.queryByText(/No espresso shots yet/i)).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(
        await screen.findByText(/No espresso shots yet/i),
      ).toBeTruthy()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('renders shots with dose and yield', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({ id: 's1', dose: '18', yield: '36' }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('Ethiopia Guji')).toBeTruthy()
    expect(table.getByText('18g')).toBeTruthy()
    expect(table.getByText('36g')).toBeTruthy()
    expect(table.getByText('1:2')).toBeTruthy()
    expect(table.getByText('Ratio')).toBeTruthy()
    expect(within(table.getByText('36g').closest('td')!).queryByText('1:2')).toBeNull()
  })

  it('filters shots by the free-text filter', async () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    const guji = makeRecentShot({
      id: 's1',
      coffeeId: 'c1',
      coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
    })
    const huila = makeRecentShot({
      id: 's2',
      coffeeId: 'c2',
      coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
    })
    seedLog(queryClient, trpc, [guji, huila])
    seedEspressoShotPage(queryClient, trpc, [huila], 1, undefined, { q: 'Huila' })

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('Ethiopia Guji')).toBeTruthy()
    expect(table.getByText('Colombia Huila')).toBeTruthy()

    const filter = screen.getByPlaceholderText('Filter shots...')
    expect(filter.getAttribute('maxLength')).toBe(String(ESPRESSO_SHOT_Q_MAX))
    fireEvent.change(filter, {
      target: { value: 'Huila' },
    })

    await waitFor(() => expect(table.queryByText('Ethiopia Guji')).toBeNull())
    expect(table.getByText('Colombia Huila')).toBeTruthy()
  })

  it('renders the recipe columns', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({
        id: 's1',
        dose: '18',
        yield: '36',
        time: 28,
        grindSetting: '4.5',
      }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('18g')).toBeTruthy() // dose
    expect(table.getByText('36g')).toBeTruthy() // yield
    expect(table.getByText('1:2')).toBeTruthy()
    expect(table.getByText('Ratio')).toBeTruthy()
    expect(table.getByText('28s')).toBeTruthy() // time
    expect(table.getByText('4.5')).toBeTruthy() // grind setting
  })

  it('shows the computed ratio as its own card-summary field', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({ id: 's1', dose: '18', yield: '36' }),
    ])

    const { container } = render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const cards = cardList(container)
    const yieldStat = within(cards).getByText('Yield').closest('div')!
    expect(within(yieldStat).getByText('36g')).toBeTruthy()
    expect(within(yieldStat).queryByText('1:2')).toBeNull()
    const ratioStat = within(cards).getByText('Ratio').closest('div')!
    expect(within(ratioStat).getByText('1:2')).toBeTruthy()
  })

  it('shows no ratio when dose is missing', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({ id: 's1', dose: null, yield: '36' }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('36g')).toBeTruthy()
    expect(table.queryByText(/^1:/)).toBeNull()
  })

  it('does not leave an empty ratio slot on the card when there is no ratio', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({ id: 's1', dose: null, yield: '36' }),
    ])

    const { container } = render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const cards = cardList(container)
    expect(within(cards).queryByText('Ratio')).toBeNull()
    const yieldStat = within(cards).getByText('Yield').closest('div')!
    expect(within(yieldStat).getByText('36g')).toBeTruthy()
  })

  it('shows no ratio when yield is missing', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({ id: 's1', dose: '18', yield: null }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('18g')).toBeTruthy()
    expect(table.queryByText(/^1:/)).toBeNull()
  })

  it('falls back to a dash for missing recipe values', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({
        id: 's1',
        dose: null,
        yield: null,
        time: null,
        grindSetting: null,
        notes: null,
      }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getAllByText('—').length).toBeGreaterThanOrEqual(4)
    expect(table.getByText('No notes...')).toBeTruthy()
  })

  it('highlights the dialed-in row and not the others', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({
        id: 's1',
        isDialedIn: true,
        coffeeId: 'c1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      }),
      makeRecentShot({
        id: 's2',
        isDialedIn: false,
        coffeeId: 'c2',
        coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
      }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    const dialedRow = table.getByText('Ethiopia Guji').closest('tr')!
    const otherRow = table.getByText('Colombia Huila').closest('tr')!
    expect(dialedRow.className).toContain('bg-primary')
    expect(otherRow.className).not.toContain('bg-primary')
  })

  it('links each row to its edit page and the header to the new-shot form', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({ id: 's1' }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    // The edit control is an icon button wrapped in a Link; walk to the anchor.
    const editAnchor = table
      .getByRole('button', { name: 'Edit shot' })
      .closest('a')
    expect(editAnchor?.getAttribute('href')).toBe('/espresso/s1/edit')
    // Header action links to the log form.
    const logAnchor = screen
      .getByRole('button', { name: 'Log Shot' })
      .closest('a')
    expect(logAnchor?.getAttribute('href')).toBe('/espresso/new')
  })

  it('reflects each shot’s dialed-in state on the crosshair toggle', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({
        id: 's1',
        isDialedIn: true,
        coffeeId: 'c1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      }),
      makeRecentShot({
        id: 's2',
        isDialedIn: false,
        coffeeId: 'c2',
        coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
      }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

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
    seedLog(queryClient, trpc, [
      makeRecentShot({
        id: 's1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    fireEvent.click(table.getByRole('button', { name: 'Delete shot' }))

    const dialog = within(screen.getByRole('dialog'))
    expect(
      dialog.getByText(/Are you sure you want to delete this shot/i),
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
      seedLog(queryClient, trpc, [
        makeRecentShot({
          id: 's1',
          isDialedIn: false,
          coffeeId: 'c1',
          coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        }),
      ])

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      const table = within(screen.getByRole('table'))
      fireEvent.click(
        table.getByRole('button', { name: 'Mark Ethiopia Guji as dialed in' }),
      )

      await waitFor(() =>
        expect(
          fetchSpy.mock.calls.some((call) =>
            String(call[0]).includes('dialedInBrew.set'),
          ),
        ).toBe(true),
      )
      const setCall = fetchSpy.mock.calls.find((call) =>
        String(call[0]).includes('dialedInBrew.set'),
      )!
      const [, init] = setCall
      const body = String(init?.body ?? '')
      expect(body).toContain('s1')
      expect(body).toContain('espresso')
      await waitFor(() =>
        expect(mocks.track).toHaveBeenCalledWith('brew_dialed_in', {
          method: 'espresso',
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
      seedLog(queryClient, trpc, [
        makeRecentShot({
          id: 's1',
          isDialedIn: true,
          coffeeId: 'c1',
          coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        }),
      ])

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      const table = within(screen.getByRole('table'))
      fireEvent.click(
        table.getByRole('button', { name: 'Dialed in Ethiopia Guji — clear' }),
      )

      await waitFor(() =>
        expect(
          fetchSpy.mock.calls.some((call) =>
            String(call[0]).includes('dialedInBrew.unset'),
          ),
        ).toBe(true),
      )
      const unsetCall = fetchSpy.mock.calls.find((call) =>
        String(call[0]).includes('dialedInBrew.unset'),
      )!
      const [, init] = unsetCall
      const body = String(init?.body ?? '')
      expect(body).toContain('s1')
      await waitFor(() => expect(queryClient.isMutating()).toBe(0))
      expect(mocks.track).not.toHaveBeenCalled()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('deletes the shot when the confirmation dialog is confirmed', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(trpcSuccess())
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      const shot = makeRecentShot({ id: 's1' })
      seedLog(queryClient, trpc, [shot])
      queryClient.setQueryData(trpc.dialedInBrew.list.queryKey(), [])

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      const table = within(screen.getByRole('table'))
      fireEvent.click(table.getByRole('button', { name: 'Delete shot' }))
      const dialog = within(screen.getByRole('dialog'))
      fireEvent.click(dialog.getByRole('button', { name: 'Delete' }))

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
      const deleteCall = fetchSpy.mock.calls.find((call) =>
        String(call[0]).includes('espressoShot.delete'),
      )
      expect(deleteCall).toBeTruthy()
      const [, init] = deleteCall!
      expect(String(init?.body ?? '')).toContain('s1')
      await waitFor(() => {
        expect(
          queryClient.getQueryState(trpc.dialedInBrew.list.queryKey())
            ?.isInvalidated,
        ).toBe(true)
      })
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
    seedLog(queryClient, trpc, [
      makeRecentShot({
        id: 's1',
        coffeeId: 'c1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        notes: 'tasted bright',
      }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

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
    expect(detail.getByText('tasted bright')).toBeTruthy()

    fireEvent.click(row)
    expect(region.className).toContain('grid-rows-[0fr]')
  })

  it('keeps only one desktop row expanded at a time (accordion)', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({
        id: 's1',
        coffeeId: 'c1',
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      }),
      makeRecentShot({
        id: 's2',
        coffeeId: 'c2',
        coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
      }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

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
      seedLog(queryClient, trpc, [
        makeRecentShot({
          id: 's1',
          isDialedIn: false,
          coffeeId: 'c1',
          coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        }),
      ])

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

      const table = within(screen.getByRole('table'))
      const region = detailRegionFor('Ethiopia Guji')

      // Dialed-in toggle, Edit link, and Delete trigger all sit in cardHideLabel
      // control cells, whose clicks are stopped from bubbling to the row toggle.
      fireEvent.click(
        table.getByRole('button', { name: 'Mark Ethiopia Guji as dialed in' }),
      )
      expect(region.className).toContain('grid-rows-[0fr]')

      fireEvent.click(table.getByRole('button', { name: 'Edit shot' }))
      expect(region.className).toContain('grid-rows-[0fr]')

      fireEvent.click(table.getByRole('button', { name: 'Delete shot' }))
      expect(region.className).toContain('grid-rows-[0fr]')
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('loads the next page when Load more is pressed', async () => {
    const extra = makeRecentShot({
      id: 's-next',
      coffeeId: 'c-next',
      coffee: makeRecentCoffee({ id: 'c-next', name: 'Coffee extra' }),
    })
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      trpcSuccess({
        items: [extra],
        total: ESPRESSO_SHOT_PAGE_SIZE + 1,
        nextCursor: null,
      }),
    )
    const { queryClient, trpc, Wrapper } = createTestProviders({
      fetch: fetchMock,
    })
    const first = Array.from({ length: ESPRESSO_SHOT_PAGE_SIZE }, (_, index) =>
      makeRecentShot({
        id: espressoShotFixtureId(index),
        coffeeId: `c${index}`,
        coffee: makeRecentCoffee({ id: `c${index}`, name: `Coffee ${index}` }),
      }),
    )
    seedLog(queryClient, trpc, first, first.length + 1)

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('Coffee 0')).toBeTruthy()
    expect(table.queryByText('Coffee extra')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await table.findByText('Coffee extra')).toBeTruthy()
    // Load more appends; it does not replace the page already shown.
    expect(table.getByText('Coffee 0')).toBeTruthy()
  })

  it('lists coffees from the library, not only loaded shots', async () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    const loaded = makeRecentShot({
      id: 's1',
      coffeeId: 'c1',
      coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
    })
    seedLog(queryClient, trpc, [loaded], 1, {
      coffees: [
        makeCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
        makeCoffee({ id: 'c-unloaded', name: 'Kenya Nyeri' }),
      ],
    })
    seedEspressoShotPage(queryClient, trpc, [], 0, undefined, {
      coffeeId: 'c-unloaded',
    })

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
    fireEvent.click(screen.getByRole('button', { name: 'All coffees' }))
    fireEvent.click(screen.getByRole('option', { name: 'Kenya Nyeri' }))

    // Kenya Nyeri is the filter, and its (empty) page loaded: no spinner, no
    // error, and no Guji row left over.
    expect(screen.getByRole('button', { name: 'Kenya Nyeri' })).toBeTruthy()
    expect(
      await within(screen.getByRole('table')).findByText('No results.'),
    ).toBeTruthy()
    expect(screen.queryByText('Ethiopia Guji')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('drops a coffee filter once the catalog loads without that coffee', async () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    const guji = makeRecentShot({
      id: 's1',
      coffeeId: 'c1',
      coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
    })
    const huila = makeRecentShot({
      id: 's2',
      coffeeId: 'c2',
      coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
    })
    seedLog(queryClient, trpc, [guji, huila])
    seedEspressoShotPage(queryClient, trpc, [huila], 1, undefined, {
      coffeeId: 'c2',
    })

    const failCatalogRefresh = async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockRejectedValue(new Error('Network request failed'))
      try {
        await act(async () => {
          await queryClient.refetchQueries({
            queryKey: trpc.coffee.getAll.queryKey(),
          })
          // Query notifies observers on a later tick; let the feed re-render.
          await new Promise((resolve) => setTimeout(resolve, 0))
        })
      } finally {
        fetchSpy.mockRestore()
      }
    }

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
    fireEvent.click(screen.getByRole('button', { name: 'All coffees' }))
    fireEvent.click(screen.getByRole('option', { name: 'Colombia Huila' }))
    await waitFor(() =>
      expect(screen.queryByText('Ethiopia Guji')).toBeNull(),
    )

    // A failed refresh says nothing about Huila, so the pick stands.
    await failCatalogRefresh()
    expect(screen.queryByText('Ethiopia Guji')).toBeNull()
    expect(screen.getByRole('button', { name: 'Colombia Huila' })).toBeTruthy()

    // Huila was deleted in another tab.
    act(() => {
      seedCoffees(queryClient, trpc, coffeesFromShots([guji]))
    })
    expect(await screen.findAllByText('Ethiopia Guji')).not.toHaveLength(0)
    expect(screen.getByRole('button', { name: 'All coffees' })).toBeTruthy()

    // A later failed refresh must not bring the deleted pick back.
    await failCatalogRefresh()
    expect(screen.getAllByText('Ethiopia Guji')).not.toHaveLength(0)
    expect(screen.getByRole('button', { name: 'All coffees' })).toBeTruthy()
  })

  it('filters shots by coffee on the server', async () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    const guji = makeRecentShot({
      id: 's1',
      coffeeId: 'c1',
      coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
    })
    const huila = makeRecentShot({
      id: 's2',
      coffeeId: 'c2',
      coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
    })
    // Only the server has this shot, so a client-side filter cannot show it.
    const serverOnly = makeRecentShot({
      id: 's3',
      coffeeId: 'c2',
      grindSetting: 'server-only',
      coffee: makeRecentCoffee({ id: 'c2', name: 'Colombia Huila' }),
    })
    seedLog(queryClient, trpc, [guji, huila])
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        trpcSuccess({ items: [serverOnly], total: 1, nextCursor: null }),
      )
    try {
      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      fireEvent.click(screen.getByRole('button', { name: 'All coffees' }))
      fireEvent.click(screen.getByRole('option', { name: 'Colombia Huila' }))

      await waitFor(() =>
        expect(
          within(screen.getByRole('table')).getByText('server-only'),
        ).toBeTruthy(),
      )
      expect(
        within(screen.getByRole('table')).queryByText('Ethiopia Guji'),
      ).toBeNull()
      const input = new URL(
        String(fetchSpy.mock.calls[0][0]),
        'http://localhost',
      ).searchParams.get('input')
      const batch: Record<string, { json?: unknown }> = JSON.parse(
        input ?? '{}',
      )
      expect(batch['0'].json).toMatchObject({ coffeeId: 'c2' })
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('names same-name coffees with their roaster, sealed or not', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({
        id: 's1',
        coffeeId: 'c1',
        coffee: {
          ...makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
          roaster: {
            id: 'r1',
            userId: 'u1',
            name: 'Sey',
            nameKey: 'sey',
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
      }),
      makeRecentShot({
        id: 's2',
        coffeeId: 'c2',
        sealed: true,
        sealedAt: new Date('2026-07-01T00:00:00.000Z'),
        coffee: {
          ...makeRecentCoffee({ id: 'c2', name: 'Ethiopia Guji' }),
          roaster: {
            id: 'r2',
            userId: 'u1',
            name: 'Onyx',
            nameKey: 'onyx',
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
      }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
    const table = within(screen.getByRole('table'))
    expect(table.getByTitle('Ethiopia Guji · Sey').textContent).toBe(
      'Ethiopia Guji · Sey',
    )
    expect(table.getByTitle('Ethiopia Guji · Onyx').textContent).toBe(
      'Ethiopia Guji · Onyx',
    )
    expect(screen.getByText('Sey', { selector: 'p' })).toBeTruthy()
    expect(
      screen.getByText('Onyx', { selector: 'p' }).className,
    ).not.toContain('line-clamp')
  })

  it('renders a long coffee name and roaster in full in the table and on the card', () => {
    const longName = `Ethiopia Guji${' Washed Natural Anaerobic Honey Lot 42'.repeat(3)}`
    const longRoaster = `Sey${' Coffee Roasting Company of Brooklyn'.repeat(3)}`
    const { queryClient, trpc, Wrapper } = createTestProviders()
    seedLog(queryClient, trpc, [
      makeRecentShot({
        id: 's1',
        coffeeId: 'c1',
        coffee: {
          ...makeRecentCoffee({ id: 'c1', name: longName }),
          roaster: {
            id: 'r1',
            userId: 'u1',
            name: longRoaster,
            nameKey: 'sey',
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
      }),
    ])

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
    expect(screen.getAllByText(longName)).toHaveLength(2)
    expect(
      within(screen.getByRole('table')).getByTitle(
        `${longName} · ${longRoaster}`,
      ).textContent,
    ).toBe(`${longName} · ${longRoaster}`)
    expect(screen.getByText(longRoaster, { selector: 'p' })).toBeTruthy()
  })

  it('re-enables Load more when the filter changes during a load-more', async () => {
    let settleLoadMore = () => {}
    const pendingLoadMore = new Promise<Response>((resolve) => {
      settleLoadMore = () =>
        resolve(
          trpcSuccess({
            items: [
              makeRecentShot({
                id: espressoShotFixtureId(999),
                coffeeId: 'c-stale',
                coffee: makeRecentCoffee({
                  id: 'c-stale',
                  name: 'Stale extra',
                }),
              }),
            ],
            total: ESPRESSO_SHOT_PAGE_SIZE + 1,
            nextCursor: null,
          }),
        )
    })
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input, init) => {
        if (isEspressoCursorRequest(input, init)) return pendingLoadMore
        return Promise.resolve(trpcSuccess())
      })
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      const first = Array.from({ length: ESPRESSO_SHOT_PAGE_SIZE }, (_, index) =>
        makeRecentShot({
          id: espressoShotFixtureId(index),
          coffeeId: `c${index}`,
          coffee: makeRecentCoffee({
            id: `c${index}`,
            name: `Coffee ${index}`,
          }),
        }),
      )
      const huilaPage = Array.from(
        { length: ESPRESSO_SHOT_PAGE_SIZE },
        (_, index) =>
          makeRecentShot({
            id: espressoShotFixtureId(100 + index),
            coffeeId: 'c-huila',
            coffee: makeRecentCoffee({
              id: 'c-huila',
              name: index === 0 ? 'Colombia Huila' : `Huila ${index}`,
            }),
          }),
      )
      seedLog(queryClient, trpc, first, first.length + 1, {
        coffees: [
          ...coffeesFromShots(first),
          makeCoffee({ id: 'c-huila', name: 'Colombia Huila' }),
        ],
      })
      seedEspressoShotPage(
        queryClient,
        trpc,
        huilaPage,
        huilaPage.length + 1,
        undefined,
        { q: 'Huila' },
      )

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      // Text queries, not role queries: role queries walk every row on each
      // waitFor poll, which nears the timeout under CI coverage.
      fireEvent.click(screen.getByText('Load more'))
      await waitFor(() =>
        expect(
          screen.getByText('Load more').getAttribute('aria-disabled'),
        ).toBe('true'),
      )

      fireEvent.change(screen.getByPlaceholderText('Filter shots...'), {
        target: { value: 'Huila' },
      })
      expect(screen.getByPlaceholderText('Filter shots...')).toHaveProperty(
        'value',
        'Huila',
      )
      expect(
        screen.getByText('Load more').getAttribute('aria-disabled'),
      ).toBe('true')

      await waitFor(
        () => {
          expect(
            within(screen.getByRole('table')).getByText('Colombia Huila'),
          ).toBeTruthy()
          expect(
            screen.getByText('Load more').getAttribute('aria-disabled'),
          ).toBe('false')
        },
        { timeout: FILTER_SETTLE_TIMEOUT_MS },
      )
      settleLoadMore()
      await act(async () => {
        await pendingLoadMore
      })
      await waitFor(() => {
        expect(
          within(screen.getByRole('table')).getByText('Colombia Huila'),
        ).toBeTruthy()
        expect(
          screen.getByText('Load more').getAttribute('aria-disabled'),
        ).toBe('false')
      })
      expect(
        within(screen.getByRole('table')).queryByText('Stale extra'),
      ).toBeNull()
    } finally {
      settleLoadMore()
      fetchSpy.mockRestore()
    }
  }, LOAD_MORE_DURING_FILTER_TIMEOUT_MS)

  it('keeps a deleted shot out of a history page that was loading', async () => {
    let settleLoadMore = () => {}
    const pendingLoadMore = new Promise<Response>((resolve) => {
      settleLoadMore = () =>
        resolve(
          trpcSuccess({ items: [], total: ESPRESSO_SHOT_PAGE_SIZE, nextCursor: null }),
        )
    })
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input, init) => {
        if (isEspressoCursorRequest(input, init)) return pendingLoadMore
        // The delete's refresh can batch these, so each keeps its own slot.
        return Promise.resolve(
          trpcBatchSuccess(input, (procedure) =>
            procedure === 'espressoShot.getRecent'
              ? { items: [], total: 0, nextCursor: null }
              : procedure === 'coffee.getAll'
                ? coffeesFromShots(first)
                : {},
          ),
        )
      })
    const first = Array.from({ length: ESPRESSO_SHOT_PAGE_SIZE }, (_, index) =>
      makeRecentShot({
        id: espressoShotFixtureId(index),
        coffeeId: `c${index}`,
        coffee: makeRecentCoffee({
          id: `c${index}`,
          name: index === 0 ? 'Colombia Huila' : `Coffee ${index}`,
        }),
      }),
    )
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      seedLog(queryClient, trpc, first, first.length + 1)
      seedEspressoShotPage(queryClient, trpc, [first[0]], 1, undefined, {
        q: 'Huila',
      })
      queryClient.setQueryData(trpc.dialedInBrew.list.queryKey(), [])

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
      await waitFor(() =>
        expect(
          screen
            .getByRole('button', { name: 'Load more' })
            .getAttribute('aria-disabled'),
        ).toBe('true'),
      )
      fireEvent.change(screen.getByPlaceholderText('Filter shots...'), {
        target: { value: 'Huila' },
      })
      await waitFor(
        () =>
          expect(
            within(screen.getByRole('table')).queryByText('Coffee 1'),
          ).toBeNull(),
        { timeout: FILTER_SETTLE_TIMEOUT_MS },
      )

      fireEvent.click(
        within(screen.getByRole('table')).getByRole('button', {
          name: 'Delete shot',
        }),
      )
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Delete',
        }),
      )
      await waitFor(() =>
        expect(
          within(screen.getByRole('table')).queryByText('Colombia Huila'),
        ).toBeNull(),
      )
      settleLoadMore()
      await act(async () => {
        await pendingLoadMore
      })
      // The held page's reply is processed after the fetch resolves; read the
      // cache only once nothing can still write it.
      await waitFor(() =>
        expect(
          queryClient.getQueryState(espressoShotInfiniteOptions(trpc).queryKey)
            ?.fetchStatus,
        ).toBe('idle'),
      )

      const history = queryClient.getQueryData(
        espressoShotInfiniteOptions(trpc).queryKey,
      )
      const ids = history?.pages.flatMap((page) => page.items.map((s) => s.id))
      // Only the deleted shot is gone; the held page added nothing.
      expect(ids).toEqual(first.slice(1).map((shot) => shot.id))
    } finally {
      settleLoadMore()
      fetchSpy.mockRestore()
    }
  }, LOAD_MORE_DURING_FILTER_TIMEOUT_MS)

  it('retries a failed load-more from the error', async () => {
    const extra = makeRecentShot({
      id: espressoShotFixtureId(20),
      coffeeId: 'c-next',
      coffee: makeRecentCoffee({ id: 'c-next', name: 'Coffee extra' }),
    })
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce(
        trpcSuccess({
          items: [extra],
          total: ESPRESSO_SHOT_PAGE_SIZE + 1,
          nextCursor: null,
        }),
      )
    const { queryClient, trpc, Wrapper } = createTestProviders({
      fetch: fetchMock,
    })
    const first = Array.from({ length: ESPRESSO_SHOT_PAGE_SIZE }, (_, index) =>
      makeRecentShot({
        id: espressoShotFixtureId(index),
        coffeeId: `c${index}`,
        coffee: makeRecentCoffee({ id: `c${index}`, name: `Coffee ${index}` }),
      }),
    )
    seedLog(queryClient, trpc, first, first.length + 1)
    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    expect(
      await screen.findByText("We couldn't load more shots. Try again."),
    ).toBeTruthy()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await within(screen.getByRole('table')).findByText('Coffee extra'),
    ).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    // The failed request and its retry both continue from page one's cursor.
    const cursors = fetchMock.mock.calls.map(([url]) => {
      const input = new URL(String(url), 'http://localhost').searchParams.get(
        'input',
      )
      const batch: Record<string, { json?: { cursor?: string } }> = JSON.parse(
        input ?? '{}',
      )
      return batch['0'].json?.cursor
    })
    const cursor = espressoShotCursor(first[first.length - 1])
    expect(cursors).toEqual([cursor, cursor])
  })

  it('keeps remaining shots visible when a refetch after delete fails', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      if (String(input).includes('espressoShot.delete')) {
        return Promise.resolve(trpcSuccess())
      }
      return Promise.reject(new Error('Network request failed'))
    })
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      const first = makeRecentShot({
        id: espressoShotFixtureId(1),
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      })
      const second = makeRecentShot({
        id: espressoShotFixtureId(2),
        coffeeId: 'c2',
        coffee: makeRecentCoffee({ id: 'c2', name: 'Kenya AA' }),
      })
      seedLog(queryClient, trpc, [first, second])
      queryClient.setQueryData(trpc.dialedInBrew.list.queryKey(), [])

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      const table = within(screen.getByRole('table'))
      expect(table.getByText('Ethiopia Guji')).toBeTruthy()
      expect(table.getByText('Kenya AA')).toBeTruthy()

      const ethiopiaRow = table.getByText('Ethiopia Guji').closest('tr')
      expect(ethiopiaRow).toBeTruthy()
      fireEvent.click(
        within(ethiopiaRow!).getByRole('button', {
          name: 'Delete shot',
        }),
      )
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Delete',
        }),
      )

      const shotError = await screen.findByText(ESPRESSO_LOAD_FAILED)
      expect(
        within(shotError.parentElement!).getByRole('button', {
          name: 'Try again',
        }),
      ).toBeTruthy()
      expect(table.queryByText('Ethiopia Guji')).toBeNull()
      expect(table.getByText('Kenya AA')).toBeTruthy()
      expect(table.getByRole('button', { name: 'Edit shot' })).toBeTruthy()
      expect(table.getByRole('button', { name: 'Delete shot' })).toBeTruthy()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('removes a loaded-more shot when refetch after delete fails', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      if (String(input).includes('espressoShot.delete')) {
        return Promise.resolve(trpcSuccess())
      }
      return Promise.reject(new Error('Network request failed'))
    })
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      const first = Array.from({ length: ESPRESSO_SHOT_PAGE_SIZE }, (_, index) =>
        makeRecentShot({
          id: espressoShotFixtureId(index),
          coffeeId: `c${index}`,
          coffee: makeRecentCoffee({
            id: `c${index}`,
            name: `Coffee ${index}`,
          }),
        }),
      )
      const kept = makeRecentShot({
        id: espressoShotFixtureId(100),
        coffeeId: 'c-kept',
        coffee: makeRecentCoffee({ id: 'c-kept', name: 'Coffee kept' }),
      })
      const removed = makeRecentShot({
        id: espressoShotFixtureId(101),
        coffeeId: 'c-removed',
        coffee: makeRecentCoffee({ id: 'c-removed', name: 'Coffee removed' }),
      })
      seedLog(queryClient, trpc, first, first.length + 2)
      seedLog(queryClient, trpc, [kept, removed], first.length + 2, {
        cursor: espressoShotCursor(first[first.length - 1]),
      })
      queryClient.setQueryData(trpc.dialedInBrew.list.queryKey(), [])

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      const table = within(screen.getByRole('table'))
      expect(await table.findByText('Coffee kept')).toBeTruthy()
      expect(table.getByText('Coffee removed')).toBeTruthy()

      const removedRow = table.getByText('Coffee removed').closest('tr')
      expect(removedRow).toBeTruthy()
      fireEvent.click(
        within(removedRow!).getByRole('button', {
          name: 'Delete shot',
        }),
      )
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Delete',
        }),
      )

      expect(await screen.findByText(ESPRESSO_LOAD_FAILED)).toBeTruthy()
      expect(table.getByText('Coffee 0')).toBeTruthy()
      expect(table.getByText('Coffee kept')).toBeTruthy()
      expect(table.queryByText('Coffee removed')).toBeNull()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('deletes the original shot when a refetch inserts a row ahead of an open dialog', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(trpcSuccess())
    try {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      const first = makeRecentShot({
        id: espressoShotFixtureId(1),
        coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
      })
      const second = makeRecentShot({
        id: espressoShotFixtureId(2),
        coffeeId: 'c2',
        coffee: makeRecentCoffee({ id: 'c2', name: 'Kenya AA' }),
      })
      seedLog(queryClient, trpc, [first, second])
      queryClient.setQueryData(trpc.dialedInBrew.list.queryKey(), [])

      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      const table = within(screen.getByRole('table'))
      const kenyaRow = table.getByText('Kenya AA').closest('tr')
      expect(kenyaRow).toBeTruthy()
      fireEvent.click(
        within(kenyaRow!).getByRole('button', {
          name: 'Delete shot',
        }),
      )
      expect(screen.getByRole('dialog')).toBeTruthy()

      const inserted = makeRecentShot({
        id: espressoShotFixtureId(0),
        coffeeId: 'c0',
        coffee: makeRecentCoffee({ id: 'c0', name: 'Costa Rica' }),
      })
      seedEspressoShotPage(queryClient, trpc, [inserted, first, second])

      expect(await table.findByText('Costa Rica')).toBeTruthy()
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Delete',
        }),
      )

      await waitFor(() => {
        const deleteCall = fetchSpy.mock.calls.find((call) =>
          trpcCallText(call[0], call[1]).includes('espressoShot.delete'),
        )
        expect(deleteCall).toBeTruthy()
        expect(trpcCallText(deleteCall![0], deleteCall![1])).toContain(
          second.id,
        )
        expect(trpcCallText(deleteCall![0], deleteCall![1])).not.toContain(
          inserted.id,
        )
      })
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('hides the previous filter’s shots while the next page is pending', async () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    const guji = makeRecentShot({
      id: 's1',
      coffeeId: 'c1',
      coffee: makeRecentCoffee({ id: 'c1', name: 'Ethiopia Guji' }),
    })
    seedLog(queryClient, trpc, [guji])
    void queryClient.prefetchInfiniteQuery({
      ...espressoShotInfiniteOptions(trpc, { q: 'zzz' }),
      queryFn: () => new Promise<never>(() => {}),
    })

    render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
    expect(screen.getAllByText('Ethiopia Guji').length).toBeGreaterThan(0)

    fireEvent.change(screen.getByPlaceholderText('Filter shots...'), {
      target: { value: 'zzz' },
    })
    expect(screen.getByPlaceholderText('Filter shots...')).toHaveProperty(
      'value',
      'zzz',
    )
    expect(screen.getByRole('table')).toBeTruthy()

    expect(await screen.findByRole('status')).toBeTruthy()
    expect(screen.getByText(ESPRESSO_LOADING_SHOTS)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit shot' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete shot' })).toBeNull()
  })

  it('hides Load more after an empty last page', async () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    const first = Array.from({ length: ESPRESSO_SHOT_PAGE_SIZE }, (_, index) =>
      makeRecentShot({
        id: espressoShotFixtureId(index),
        coffeeId: `c${index}`,
        coffee: makeRecentCoffee({ id: `c${index}`, name: `Coffee ${index}` }),
      }),
    )
    const cursor = espressoShotCursor(first[first.length - 1])
    seedEspressoShotPage(
      queryClient,
      trpc,
      first,
      first.length,
      undefined,
      {},
      cursor,
    )
    seedCoffees(queryClient, trpc, coffeesFromShots(first))
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      trpcSuccess({ items: [], total: first.length, nextCursor: null }),
    )
    try {
      render(<EspressoBrewsSection picker={null} />, { wrapper: Wrapper })
      // Text queries, not role queries: role queries walk all 20 rows on every
      // waitFor poll, which nears the timeout under CI coverage.
      fireEvent.click(screen.getByText('Load more'))
      await waitFor(() => expect(screen.queryByText('Load more')).toBeNull())
      expect(within(screen.getByRole('table')).getByText('Coffee 0')).toBeTruthy()
      // A failed request also hides Load more, behind its retry.
      expect(
        screen.queryByText("We couldn't load more shots. Try again."),
      ).toBeNull()
      expect(screen.queryByText('Try again')).toBeNull()
    } finally {
      fetchSpy.mockRestore()
    }
  })
})
