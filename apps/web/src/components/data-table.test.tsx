import {
  createColumnHelper,
  createExpandedRowModel,
  createPaginatedRowModel,
  useTable,
} from '@tanstack/react-table'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useAccordionExpansion } from '@/hooks/use-accordion-expansion'
import { cardList } from '@/test/card-list'
import { DataTable, appFeatures, withRowModels } from './data-table'
import type { ColumnDef, Row } from '@tanstack/react-table'
import type { AppFeatures } from './data-table'
import type { ReactNode } from 'react'

const pagedFeatures = withRowModels({
  paginatedRowModel: createPaginatedRowModel(),
})
const expandingFeatures = withRowModels({
  expandedRowModel: createExpandedRowModel(),
})

type CoffeeRow = { name: string; roaster: string; notes?: string }

const columnHelper = createColumnHelper<AppFeatures, CoffeeRow>()
const columns = columnHelper.columns([
  columnHelper.accessor('name', { header: 'Coffee' }),
  columnHelper.accessor('roaster', { header: 'Roaster' }),
])

// DataTable takes a built TanStack Table instance; this wrapper supplies one.
function DataTableHarness({
  data,
  columns: cols = columns,
  rowClassName,
}: {
  data: Array<CoffeeRow>
  columns?: Array<ColumnDef<AppFeatures, CoffeeRow, any>>
  rowClassName?: (row: Row<AppFeatures, CoffeeRow>) => string | undefined
}) {
  const table = useTable({
    features: appFeatures,
    data,
    columns: cols,
  })
  return <DataTable table={table} rowClassName={rowClassName} />
}

// Pagination is opt-in, and needs the paginated row model plus a page size the
// data actually exceeds — otherwise both controls sit disabled.
function PaginatedHarness({ data }: { data: Array<CoffeeRow> }) {
  const table = useTable({
    features: pagedFeatures,
    data,
    columns,
    initialState: { pagination: { pageIndex: 0, pageSize: 1 } },
  })
  return <DataTable table={table} paginated />
}

describe('DataTable pagination', () => {
  const twoPages = [
    { name: 'Ethiopia Guji', roaster: 'Sey' },
    { name: 'Colombia El Paraiso', roaster: 'Onyx' },
  ]

  it('reports the current page and disables Previous on the first one', () => {
    render(<PaginatedHarness data={twoPages} />)

    expect(screen.getByText(/Page 1 of 2/)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Previous page' }),
    ).toHaveProperty('disabled', true)
  })

  it('walks forward and back through the pages', () => {
    render(<PaginatedHarness data={twoPages} />)
    const table = () => within(screen.getByRole('table'))

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(screen.getByText(/Page 2 of 2/)).toBeTruthy()
    expect(table().getByText('Colombia El Paraiso')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Next page' })).toHaveProperty(
      'disabled',
      true,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }))
    expect(screen.getByText(/Page 1 of 2/)).toBeTruthy()
    expect(table().getByText('Ethiopia Guji')).toBeTruthy()
  })

  it('hides the pager when every row fits on one page', () => {
    render(<PaginatedHarness data={twoPages.slice(0, 1)} />)

    expect(screen.queryByText(/Page \d+ of/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull()
  })

  it('keeps the pager with Next disabled while the next page loads', () => {
    function LoadingHarness() {
      const table = useTable({
        features: pagedFeatures,
        data: twoPages.slice(0, 1),
        columns,
        initialState: { pagination: { pageIndex: 0, pageSize: 1 } },
      })
      return (
        <DataTable
          table={table}
          paginated
          loadNextPage={() => {}}
          loadingNextPage
        />
      )
    }
    render(<LoadingHarness />)

    expect(screen.getByText(/Page 1 of 1/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Next page' })).toHaveProperty(
      'disabled',
      true,
    )
  })

  it('hides the pager when there are no rows', () => {
    render(<PaginatedHarness data={[]} />)

    expect(screen.queryByText(/Page \d+ of/)).toBeNull()
  })
})

describe('DataTable missing values', () => {
  type Shot = { name: string; dose: string | null; time: number | null }
  const shotHelper = createColumnHelper<AppFeatures, Shot>()
  const shotColumns = shotHelper.columns([
    shotHelper.accessor('name', {
      header: 'Coffee',
      meta: { cardTitle: true },
    }),
    shotHelper.accessor('dose', {
      header: 'Dose',
      cell: (info) => `${info.getValue()}g`,
      meta: { cardSummary: true, numeric: true },
    }),
    shotHelper.accessor('time', {
      header: 'Time',
      cell: (info) => `${info.getValue()}s`,
      meta: { cardSummary: true, numeric: true },
    }),
  ])

  function ShotHarness({ data }: { data: Array<Shot> }) {
    const table = useTable({
      features: appFeatures,
      data,
      columns: shotColumns,
    })
    return <DataTable table={table} />
  }

  it('shows a dash in the table and leaves the field off the card', () => {
    const { container } = render(
      <ShotHarness
        data={[{ name: 'Ethiopia Guji', dose: '18', time: null }]}
      />,
    )

    const row = within(
      within(screen.getByRole('table')).getByRole('row', {
        name: /Ethiopia Guji/,
      }),
    )
    expect(row.getByText('18g')).toBeTruthy()
    expect(row.getByText('—')).toBeTruthy()
    expect(row.queryByText('nulls')).toBeNull()

    const card = within(cardList(container))
    expect(card.getByText('Dose')).toBeTruthy()
    expect(card.getByText('18g')).toBeTruthy()
    expect(card.queryByText('Time')).toBeNull()
    expect(card.queryByText('—')).toBeNull()
  })
})

describe('DataTable', () => {
  // The component renders two layouts at once — a real table (>= md) and a
  // card list (< md). jsdom applies no CSS, so both are in the DOM; scope
  // desktop assertions to the <table> to avoid duplicate matches.
  it('renders a header and a row per item', () => {
    render(
      <DataTableHarness
        data={[
          { name: 'Ethiopia Guji', roaster: 'Sey' },
          { name: 'Colombia El Paraiso', roaster: 'Onyx' },
        ]}
      />,
    )
    const table = within(screen.getByRole('table'))
    expect(table.getByText('Coffee')).toBeTruthy()
    expect(table.getByText('Roaster')).toBeTruthy()
    expect(table.getByText('Ethiopia Guji')).toBeTruthy()
    expect(table.getByText('Colombia El Paraiso')).toBeTruthy()
  })

  it('shows an empty state when there are no rows', () => {
    render(<DataTableHarness data={[]} />)
    expect(
      within(screen.getByRole('table')).getByText('No results.'),
    ).toBeTruthy()
  })

  it('applies rowClassName only to rows the predicate matches', () => {
    render(
      <DataTableHarness
        data={[
          { name: 'Ethiopia Guji', roaster: 'Sey' },
          { name: 'Colombia El Paraiso', roaster: 'Onyx' },
        ]}
        rowClassName={(row) =>
          row.original.roaster === 'Sey' ? 'bg-primary/10' : undefined
        }
      />,
    )
    const table = within(screen.getByRole('table'))
    const matched = table.getByText('Ethiopia Guji').closest('tr')!
    const unmatched = table.getByText('Colombia El Paraiso').closest('tr')!
    expect(matched.className).toContain('bg-primary/10')
    expect(unmatched.className).not.toContain('bg-primary/10')
  })

  describe('card layout — cardFullWidth', () => {
    const cardColumns = columnHelper.columns([
      columnHelper.accessor('name', {
        header: 'Coffee',
        meta: { cardTitle: true },
      }),
      columnHelper.accessor('roaster', { header: 'Roaster' }),
      columnHelper.accessor('notes', {
        header: 'Notes',
        cell: (info) => info.getValue(),
        meta: { cardFullWidth: true },
      }),
    ])

    it('renders a cardFullWidth column outside the two-column body', () => {
      const { container } = render(
        <DataTableHarness
          columns={cardColumns}
          data={[
            {
              name: 'Ethiopia Guji',
              roaster: 'Sey',
              notes: 'Juicy, floral, long finish.',
            },
          ]}
        />,
      )
      const card = within(cardList(container))

      // The full-width column's label/value live in their own <dl>, separate
      // from the one holding the other detail fields.
      const notesLabel = card.getByText('Notes')
      const notesDl = notesLabel.closest('dl')!
      expect(
        within(notesDl).getByText('Juicy, floral, long finish.'),
      ).toBeTruthy()

      // A normal detail field lives in a different <dl> than the full-width one.
      const roasterDl = card.getByText('Roaster').closest('dl')!
      expect(roasterDl).not.toBe(notesDl)
    })

    it('still renders a cardFullWidth column when the body is empty', () => {
      const onlyNotes = columnHelper.columns([
        columnHelper.accessor('name', {
          header: 'Coffee',
          meta: { cardTitle: true },
        }),
        columnHelper.accessor('notes', {
          header: 'Notes',
          cell: (info) => info.getValue(),
          meta: { cardFullWidth: true },
        }),
      ])
      const { container } = render(
        <DataTableHarness
          columns={onlyNotes}
          data={[{ name: 'Ethiopia Guji', roaster: 'Sey', notes: 'Bright.' }]}
        />,
      )
      const card = within(cardList(container))
      expect(card.getByText('Notes')).toBeTruthy()
      expect(card.getByText('Bright.')).toBeTruthy()
    })
  })

  // The minimal-summary + expandable-detail behaviour (see ADR-0002). These
  // exercise the mobile card, so assertions are scoped to the card region.
  describe('card layout — summary and expandable detail', () => {
    type BrewLike = {
      name: string
      grind: string
      grinder: string
    }
    const brewHelper = createColumnHelper<AppFeatures, BrewLike>()
    // name = title, grind = summary (labeled), grinder = detail (default).
    const brewColumns = brewHelper.columns([
      brewHelper.accessor('name', {
        header: 'Coffee',
        meta: { cardTitle: true },
      }),
      brewHelper.accessor('grind', {
        header: 'Grind',
        meta: { cardSummary: true },
      }),
      brewHelper.accessor('grinder', { header: 'Grinder' }),
    ])

    // A DataTable with accordion expansion wired (as every real caller does).
    function ExpandableHarness({
      data,
      columns: cols,
      renderSubComponent,
    }: {
      data: Array<BrewLike>
      columns: Array<ColumnDef<AppFeatures, BrewLike, any>>
      renderSubComponent?: (row: Row<AppFeatures, BrewLike>) => ReactNode
    }) {
      const expansion = useAccordionExpansion()
      const table = useTable({
        features: expandingFeatures,
        data,
        columns: cols,
        state: { expanded: expansion.expanded },
        onExpandedChange: expansion.onExpandedChange,
        getRowCanExpand: () => true,
      })
      return <DataTable table={table} renderSubComponent={renderSubComponent} />
    }

    // Each mobile card; the collapsible detail is the grid-rows wrapper inside.
    const cards = (container: HTMLElement) =>
      Array.from(
        cardList(container).querySelectorAll<HTMLElement>(':scope > div'),
      )
    const detailRegion = (card: HTMLElement) =>
      card.querySelector<HTMLElement>('[class*="grid-rows-"]')

    it('shows summary cells up front and keeps detail cells in the collapsed region', () => {
      const { container } = render(
        <ExpandableHarness
          columns={brewColumns}
          data={[{ name: 'Ethiopia Guji', grind: '12', grinder: 'Niche' }]}
        />,
      )
      const [card] = cards(container)
      const region = detailRegion(card)!

      // Grind (summary, labeled) shows outside the collapsible detail region —
      // its value "12" is in the summary, not the detail region.
      expect(within(card).getByText('Grind')).toBeTruthy()
      expect(region.textContent).not.toContain('12')
      // Grinder (default → detail) lives inside the collapsible region.
      expect(region.textContent).toContain('Grinder')
      expect(region.textContent).toContain('Niche')
      // Collapsed by default.
      expect(region.className).toContain('grid-rows-[0fr]')
    })

    it('expands a card on click and collapses it again on a second click', () => {
      const { container } = render(
        <ExpandableHarness
          columns={brewColumns}
          data={[{ name: 'Ethiopia Guji', grind: '12', grinder: 'Niche' }]}
        />,
      )
      const [card] = cards(container)
      expect(detailRegion(card)!.className).toContain('grid-rows-[0fr]')

      fireEvent.click(card)
      expect(detailRegion(card)!.className).toContain('grid-rows-[1fr]')

      fireEvent.click(card)
      expect(detailRegion(card)!.className).toContain('grid-rows-[0fr]')
    })

    it('is an accordion: opening one card collapses the previously open one', () => {
      const { container } = render(
        <ExpandableHarness
          columns={brewColumns}
          data={[
            { name: 'Ethiopia Guji', grind: '12', grinder: 'Niche' },
            { name: 'Colombia El Paraiso', grind: '8', grinder: 'Ode' },
          ]}
        />,
      )
      const [first, second] = cards(container)

      fireEvent.click(first)
      expect(detailRegion(first)!.className).toContain('grid-rows-[1fr]')

      fireEvent.click(second)
      expect(detailRegion(second)!.className).toContain('grid-rows-[1fr]')
      expect(detailRegion(first)!.className).toContain('grid-rows-[0fr]')
    })

    it('renders a flat card (no expander, not tappable) when there is no detail', () => {
      const flatColumns = brewHelper.columns([
        brewHelper.accessor('name', {
          header: 'Coffee',
          meta: { cardTitle: true },
        }),
        brewHelper.accessor('grind', {
          header: 'Grind',
          meta: { cardSummary: true },
        }),
      ])
      const { container } = render(
        <ExpandableHarness
          columns={flatColumns}
          data={[{ name: 'Ethiopia Guji', grind: '12', grinder: 'Niche' }]}
        />,
      )
      const [card] = cards(container)
      expect(detailRegion(card)).toBeNull()
      expect(card.className).not.toContain('cursor-pointer')
    })

    it('does not expand the card when an action control is activated', () => {
      const onAction = vi.fn()
      const actionColumns = brewHelper.columns([
        brewHelper.accessor('name', {
          header: 'Coffee',
          meta: { cardTitle: true },
        }),
        brewHelper.accessor('grinder', { header: 'Grinder' }),
        brewHelper.display({
          id: 'actions',
          header: '',
          cell: () => (
            <button type="button" onClick={onAction}>
              Delete
            </button>
          ),
          meta: { cardHideLabel: true },
        }),
      ])
      const { container } = render(
        <ExpandableHarness
          columns={actionColumns}
          data={[{ name: 'Ethiopia Guji', grind: '12', grinder: 'Niche' }]}
        />,
      )
      const [card] = cards(container)

      fireEvent.click(within(card).getByRole('button', { name: 'Delete' }))
      expect(onAction).toHaveBeenCalledTimes(1)
      // The card stayed collapsed — the action's click did not bubble to expand.
      expect(detailRegion(card)!.className).toContain('grid-rows-[0fr]')
    })

    it('keeps Edit and Delete out of the card header until the card is open', () => {
      const onEdit = vi.fn()
      const columnsWithActions = brewHelper.columns([
        brewHelper.accessor('name', {
          header: 'Coffee',
          meta: { cardTitle: true },
        }),
        brewHelper.accessor('grinder', { header: 'Grinder' }),
        brewHelper.display({
          id: 'actions',
          header: '',
          cell: () => (
            <button type="button" onClick={onEdit}>
              Edit
            </button>
          ),
          meta: { cardActions: true },
        }),
      ])
      const { container } = render(
        <ExpandableHarness
          columns={columnsWithActions}
          data={[{ name: 'Ethiopia Guji', grind: '12', grinder: 'Niche' }]}
        />,
      )
      const [card] = cards(container)
      const edit = () => within(card).getByRole('button', { name: 'Edit' })
      const details = within(card).getByRole('button', { name: 'Details' })
      expect(detailRegion(card)?.contains(edit())).toBe(true)
      expect(edit().closest('[inert]')).not.toBeNull()
      expect(details.getAttribute('aria-expanded')).toBe('false')

      fireEvent.click(details)
      expect(details.getAttribute('aria-expanded')).toBe('true')
      expect(edit().closest('[inert]')).toBeNull()
      fireEvent.click(edit())

      expect(onEdit).toHaveBeenCalledTimes(1)
      expect(detailRegion(card)?.className).toContain('grid-rows-[1fr]')
    })

    it('stays open when its details are clicked, so their text can be selected', () => {
      const { container } = render(
        <ExpandableHarness
          columns={brewColumns}
          data={[{ name: 'Ethiopia Guji', grind: '12', grinder: 'Niche' }]}
          renderSubComponent={() => <p>This Coffee is off your Shelf.</p>}
        />,
      )
      const [card] = cards(container)
      const details = within(card).getByRole('button', { name: 'Details' })
      fireEvent.click(card)
      expect(details.getAttribute('aria-expanded')).toBe('true')

      fireEvent.click(within(card).getByText('Niche'))
      expect(details.getAttribute('aria-expanded')).toBe('true')
      fireEvent.click(within(card).getByText('This Coffee is off your Shelf.'))
      expect(details.getAttribute('aria-expanded')).toBe('true')
    })
  })
})
