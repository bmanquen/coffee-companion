import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createTestProviders } from '@/test/providers'
import { makeCoffee } from '@/test/factories'
import { trpcBatchSuccess } from '@/test/trpc-response'
import { Coffee } from './index'
import type * as ReactRouter from '@tanstack/react-router'

// Link needs router context; swap it for a plain anchor for unit rendering.
// Resolve `params` into `to` (e.g. /coffees/$coffeeId/edit -> /coffees/cf1/edit)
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

// coffee.getAll returns rich DB rows, but the route reads only their names.
// Seed the cache with that narrow shape layered onto a valid makeCoffee base;
// the single cast is contained here.
type CoffeeGetAllRow = ReturnType<typeof makeCoffee>
function makeCoffeeRow(over: {
  id: string
  name: string
  notes?: string | null
  roaster?: string | null
  origins?: Array<{
    country?: string | null
    region?: string | null
    process?: string | null
  }>
  roastLevel?: string | null
  varieties?: Array<string>
  isDialedIn?: boolean
}): CoffeeGetAllRow {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above: the nested rows carry only the names the route reads
  return {
    ...makeCoffee({
      id: over.id,
      name: over.name,
      notes: over.notes ?? null,
    }),
    roaster: over.roaster ? { name: over.roaster } : null,
    origins: (over.origins ?? []).map((origin) => ({
      country: origin.country ? { name: origin.country } : null,
      region: origin.region ? { name: origin.region } : null,
      process: origin.process ? { name: origin.process } : null,
    })),
    roastLevel: over.roastLevel ? { name: over.roastLevel } : null,
    varieties: (over.varieties ?? []).map((name) => ({ name })),
    isDialedIn: over.isDialedIn ?? false,
  } as CoffeeGetAllRow
}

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

describe('Coffees page', () => {
  it('shows the empty state when there are no coffees', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [])

    render(<Coffee />, { wrapper: Wrapper })

    expect(screen.getByText(/No Coffees Yet/i)).toBeTruthy()
  })

  it('renders the identity summary columns', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
      makeCoffeeRow({
        id: 'cf1',
        name: 'Ethiopia Guji',
        roaster: 'Onyx',
        origins: [{ country: 'Ethiopia', region: 'Guji' }],
      }),
    ])

    render(<Coffee />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('Ethiopia Guji')).toBeTruthy()
    expect(table.getByText('Onyx')).toBeTruthy()
    expect(table.getByText('Ethiopia')).toBeTruthy()
    expect(table.getByText('Guji')).toBeTruthy()
  })

  it('shows each origin country and region for a blend coffee', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
      makeCoffeeRow({
        id: 'cf1',
        name: 'House Blend',
        roaster: 'Onyx',
        origins: [
          { country: 'Ethiopia', region: 'Guji' },
          { country: 'Colombia', region: 'Huila' },
        ],
      }),
    ])

    render(<Coffee />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('House Blend')).toBeTruthy()
    expect(table.getByText('Ethiopia, Colombia')).toBeTruthy()
    expect(table.getByText('Guji, Huila')).toBeTruthy()
  })

  it('shows each origin process for a blend coffee', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
      makeCoffeeRow({
        id: 'cf1',
        name: 'House Blend',
        roaster: 'Onyx',
        origins: [
          { country: 'Brazil', process: 'Natural' },
          { country: 'Guatemala', process: 'Washed' },
        ],
      }),
    ])

    render(<Coffee />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('Brazil, Guatemala')).toBeTruthy()
    fireEvent.click(table.getByText('House Blend').closest('tr')!)
    expect(
      within(detailRegionFor('House Blend')).getByText('Natural, Washed'),
    ).toBeTruthy()
  })

  it('shows a single dash when a blend has countries but no regions', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
      makeCoffeeRow({
        id: 'cf1',
        name: 'House Blend',
        roaster: 'Onyx',
        origins: [{ country: 'Ethiopia' }, { country: 'Colombia' }],
      }),
    ])

    render(<Coffee />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    expect(table.getByText('Ethiopia, Colombia')).toBeTruthy()
    expect(table.queryByText('-, -')).toBeNull()
  })

  // Search is the same on every Plan: it reaches roaster, origin, process,
  // roast level, varieties and notes, not only the name.
  it('searches coffees by name, roaster, origin and notes', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
      makeCoffeeRow({
        id: 'cf1',
        name: 'Guji Natural',
        roaster: 'Onyx',
        origins: [{ country: 'Ethiopia', region: 'Guji', process: 'Natural' }],
        roastLevel: 'Light',
        varieties: ['Heirloom'],
        notes: 'Blueberry jam',
      }),
      makeCoffeeRow({
        id: 'cf2',
        name: 'Huila Washed',
        roaster: 'Counter Culture',
        origins: [{ country: 'Colombia', region: 'Huila', process: 'Washed' }],
        roastLevel: 'Medium',
        varieties: ['Caturra'],
        notes: 'Milk chocolate',
      }),
    ])

    render(<Coffee />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    const search = (value: string) =>
      fireEvent.change(screen.getByPlaceholderText('Search coffees...'), {
        target: { value },
      })

    for (const term of [
      'onyx',
      'ethiopia',
      'guji',
      'natural',
      'light',
      'heirloom',
      'BLUEBERRY',
    ]) {
      search(term)
      expect(table.getByText('Guji Natural')).toBeTruthy()
      expect(table.queryByText('Huila Washed')).toBeNull()
    }

    search('')
    expect(table.getByText('Guji Natural')).toBeTruthy()
    expect(table.getByText('Huila Washed')).toBeTruthy()
  })

  it('expands a desktop row on click to reveal the coffee detail', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
      makeCoffeeRow({
        id: 'cf1',
        name: 'Ethiopia Guji',
        origins: [{ process: 'Washed' }],
        roastLevel: 'Light',
        varieties: ['Heirloom'],
        notes: 'jammy and bright',
      }),
    ])

    render(<Coffee />, { wrapper: Wrapper })

    const row = within(screen.getByRole('table'))
      .getByText('Ethiopia Guji')
      .closest('tr')!
    const region = detailRegionFor('Ethiopia Guji')
    expect(region.className).toContain('grid-rows-[0fr]')

    fireEvent.click(row)

    expect(region.className).toContain('grid-rows-[1fr]')
    const detail = within(region)
    expect(detail.getByText('Process')).toBeTruthy()
    expect(detail.getByText('Washed')).toBeTruthy()
    expect(detail.getByText('Roast level')).toBeTruthy()
    expect(detail.getByText('Light')).toBeTruthy()
    expect(detail.getByText('Varieties')).toBeTruthy()
    expect(detail.getByText('Heirloom')).toBeTruthy()
    expect(detail.getByText('jammy and bright')).toBeTruthy()

    fireEvent.click(row)
    expect(region.className).toContain('grid-rows-[0fr]')
  })

  describe('dialed-in on the coffee card', () => {
    const expandDetail = (name: string) => {
      fireEvent.click(
        within(screen.getByRole('table')).getByText(name).closest('tr')!,
      )
      return within(detailRegionFor(name))
    }

    it('shows Yes when the coffee has a Dialed-in Brew', () => {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
        makeCoffeeRow({
          id: 'cf1',
          name: 'Ethiopia Guji',
          isDialedIn: true,
        }),
      ])
      render(<Coffee />, { wrapper: Wrapper })

      const detail = expandDetail('Ethiopia Guji')
      expect(detail.getByText('Yes')).toBeTruthy()
    })

    it('leaves the field out when the coffee has none', () => {
      const { queryClient, trpc, Wrapper } = createTestProviders()
      queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
        makeCoffeeRow({
          id: 'cf1',
          name: 'Colombia Huila',
          isDialedIn: false,
        }),
      ])
      render(<Coffee />, { wrapper: Wrapper })

      const detail = expandDetail('Colombia Huila')
      expect(detail.queryByText('Dialed in')).toBeNull()
      expect(detail.queryByText('-')).toBeNull()
    })
  })

  it('shows roaster and origins as one line on the card and a dash in the table', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
      makeCoffeeRow({
        id: 'cf1',
        name: 'Guji Natural',
        roaster: 'Onyx',
        origins: [
          { country: 'Ethiopia', region: 'Guji' },
          { country: 'Colombia' },
        ],
      }),
      makeCoffeeRow({ id: 'cf2', name: 'Mystery Lot' }),
    ])

    const { container } = render(<Coffee />, { wrapper: Wrapper })

    const cards = container.querySelector<HTMLElement>('div.lg\\:hidden')
    expect(cards?.textContent).toContain('Onyx · Ethiopia, Guji · Colombia')
    expect(cards?.textContent).not.toContain('—')
    expect(cards?.textContent).not.toContain('Roaster')

    const mystery = within(
      within(screen.getByRole('table')).getByRole('row', {
        name: /Mystery Lot/,
      }),
    )
    expect(mystery.getAllByText('—')).toHaveLength(3)
  })

  it('keeps only one desktop row expanded at a time (accordion)', () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
      makeCoffeeRow({ id: 'cf1', name: 'Ethiopia Guji' }),
      makeCoffeeRow({ id: 'cf2', name: 'Colombia Huila' }),
    ])

    render(<Coffee />, { wrapper: Wrapper })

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

  it('does not expand the row when a control is activated', async () => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
      makeCoffeeRow({ id: 'cf1', name: 'Ethiopia Guji' }),
    ])
    // The confirmation fetches this coffee's brew count when it opens; the
    // page also reads the Shelf on mount.
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) =>
      Promise.resolve(
        trpcBatchSuccess(input, (procedure) =>
          procedure === 'coffee.shelf' ? null : 3,
        ),
      ),
    )

    render(<Coffee />, { wrapper: Wrapper })

    const table = within(screen.getByRole('table'))
    const region = detailRegionFor('Ethiopia Guji')

    // Edit link and Delete trigger sit in the cardHideLabel control cell, whose
    // clicks are stopped from bubbling to the row toggle. Each still does its own
    // job — the point is that doing it doesn't also expand the row.
    const editButton = table.getByRole('button', { name: 'Edit coffee' })
    expect(editButton.closest('a')?.getAttribute('href')).toBe(
      '/coffees/cf1/edit',
    )
    fireEvent.click(editButton)
    expect(region.className).toContain('grid-rows-[0fr]')

    // Delete opens its confirmation dialog (fires) and still doesn't expand.
    fireEvent.click(table.getByRole('button', { name: 'Delete coffee' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText(/Ethiopia Guji/)).toBeTruthy()
    // The confirmation warns with this coffee's own brew count.
    expect(
      await dialog.findByRole('button', { name: 'Delete coffee and 3 brews' }),
    ).toBeTruthy()
    expect(region.className).toContain('grid-rows-[0fr]')
  })
})

describe('Coffees page Shelf', () => {
  const renderWithShelf = (
    shelf: { size: number; coffeeIds: Array<string>; total: number } | null,
    rows = [
      makeCoffeeRow({ id: 'on', name: 'On Shelf' }),
      makeCoffeeRow({ id: 'off', name: 'Off Shelf' }),
    ],
  ) => {
    const { queryClient, trpc, Wrapper } = createTestProviders()
    queryClient.setQueryData(trpc.coffee.getAll.queryKey(), rows)
    queryClient.setQueryData(trpc.coffee.shelf.queryKey(), shelf)
    render(<Coffee />, { wrapper: Wrapper })
  }

  it('says how full a Free Shelf is, without a Pro cue below capacity', () => {
    renderWithShelf({ size: 5, coffeeIds: ['on', 'off', 'b'], total: 3 })

    const count = screen.getByRole('group', { name: 'Your Shelf' })
    expect(within(count).getByText('3 of 5 on your Shelf')).toBeTruthy()
    expect(within(count).queryByRole('link', { name: 'See Pro' })).toBeNull()
  })

  it('offers Pro once the Shelf is full', () => {
    renderWithShelf({
      size: 5,
      coffeeIds: ['on', 'off', 'b', 'c', 'd'],
      total: 6,
    })

    const count = screen.getByRole('group', { name: 'Your Shelf' })
    expect(within(count).getByText('5 of 5 on your Shelf')).toBeTruthy()
    expect(
      within(count).getByRole('link', { name: 'See Pro' }).getAttribute('href'),
    ).toBe('/pricing')
  })

  it('marks which Coffees are off the Shelf without opening them', () => {
    renderWithShelf({ size: 1, coffeeIds: ['on'], total: 2 })
    const table = within(screen.getByRole('table'))

    const offRow = table.getByText('Off Shelf').closest('tr')!
    expect(within(offRow).getByText('Off your Shelf')).toBeTruthy()
    const onRow = table.getByText('On Shelf').closest('tr')!
    expect(within(onRow).queryByText('Off your Shelf')).toBeNull()
  })

  it('shows no Shelf on a Plan that holds the whole library', () => {
    renderWithShelf(null)

    expect(screen.queryByText(/on your Shelf/)).toBeNull()
  })

  it('tells an off-Shelf Coffee its past is Sealed and keeps logging first', () => {
    renderWithShelf({ size: 1, coffeeIds: ['on'], total: 2 })
    const table = within(screen.getByRole('table'))

    fireEvent.click(table.getByText('Off Shelf').closest('tr')!)
    const off = within(detailRegionFor('Off Shelf'))
    expect(
      off.getByText(
        'This Coffee is off your Shelf. New brews stay readable — earlier ones are Sealed until you upgrade.',
      ),
    ).toBeTruthy()
    const links = off.getAllByRole('link')
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Log a brew', '/brews'],
      ['See Pro', '/pricing'],
    ])

    fireEvent.click(table.getByText('On Shelf').closest('tr')!)
    expect(
      within(detailRegionFor('On Shelf')).queryByText(/off your Shelf/),
    ).toBeNull()
  })
})

it('reads the Shelf again after a Coffee is deleted', async () => {
  const { queryClient, trpc, Wrapper } = createTestProviders()
  queryClient.setQueryData(trpc.coffee.getAll.queryKey(), [
    makeCoffeeRow({ id: 'cf1', name: 'Ethiopia Guji' }),
  ])
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) =>
    Promise.resolve(
      trpcBatchSuccess(input, (procedure) =>
        procedure === 'coffee.shelf'
          ? { size: 5, coffeeIds: ['cf1'], total: 1 }
          : procedure === 'coffee.getAll'
            ? []
            : procedure === 'coffee.brewCount'
              ? 0
              : {},
      ),
    ),
  )
  render(<Coffee />, { wrapper: Wrapper })
  await screen.findByText('1 of 5 on your Shelf')
  const shelfReads = () =>
    vi
      .mocked(globalThis.fetch)
      .mock.calls.filter(([input]) => String(input).includes('coffee.shelf'))
      .length
  const before = shelfReads()

  fireEvent.click(screen.getAllByRole('button', { name: 'Delete coffee' })[0])
  fireEvent.click(
    await within(screen.getByRole('dialog')).findByRole('button', {
      name: /^Delete/,
    }),
  )

  await vi.waitFor(() => expect(shelfReads()).toBeGreaterThan(before))
})
