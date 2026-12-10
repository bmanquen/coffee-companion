import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  createColumnHelper,
  createExpandedRowModel,
  createFilteredRowModel,
  createSortedRowModel,
  useTable,
} from '@tanstack/react-table'
import { Pencil, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { brewMatchesSearch } from '@coffee-companion/brew-display'
import {
  brewEnvironmentExtra,
  brewLogRowClass,
  renderBrewDetails,
} from '@/components/brews/brew-details'
import { ratioColumn } from '@/components/brews/brew-ratio'
import { BrewsEmptyState } from '@/components/brews/brews-empty-state'
import { DeleteBrewDialog } from '@/components/brews/delete-brew-dialog'
import { BrewDialedInCell } from '@/components/brews/dialed-in-toggle-cell'
import { CoffeeFilter } from '@/components/coffee-filter'
import { SealedRowNotice } from '@/components/brews/sealed-row'
import {
  DataTable,
  expanderColumn,
  withRowModels,
} from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useAccordionExpansion } from '@/hooks/use-accordion-expansion'
import { invalidateDeviceDialedInQueries } from '@/hooks/use-device-dialed-in'
import { useTRPC } from '@/integrations/trpc/react'
import { formatBrewRatio, formatSteepMinutes } from '@/lib/brew'
import type { ColdBrewBrewWithRelations } from '@/types'
import type { CellContext, SortingState } from '@tanstack/react-table'
import type { AppFeatures } from '@/components/data-table'

const features = withRowModels({
  expandedRowModel: createExpandedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
})

type Brew = ColdBrewBrewWithRelations

function DialedInCell({ row }: CellContext<AppFeatures, Brew, unknown>) {
  return <BrewDialedInCell brewingMethod="coldBrew" brew={row.original} />
}

function ActionsCell({ row }: CellContext<AppFeatures, Brew, unknown>) {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const deleteBrew = useMutation(
    trpc.coldBrewBrew.delete.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.coldBrewBrew.getAll.queryOptions())
        invalidateDeviceDialedInQueries(queryClient, trpc)
      },
    }),
  )

  const brew = row.original

  return (
    <div className="flex items-center justify-end gap-1">
      <Link to="/cold-brew/$brewId/edit" params={{ brewId: brew.id }}>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label="Edit brew"
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </Link>
      <DeleteBrewDialog
        noun="brew"
        coffeeName={brew.coffee.name}
        isPending={deleteBrew.isPending}
        onDelete={() => deleteBrew.mutate(brew.id)}
      />
    </div>
  )
}

const columnHelper = createColumnHelper<AppFeatures, Brew>()

// The dial-in summary (see ADR-0002): coffee identity, then the cold brew
// levers — Grind · Dose · Water · Steep (steep in hours/minutes). Cold brew is
// methodless (ADR-0001), so no Method Variant column. Grinder, device, Brew
// Environment, days off roast and notes are demoted to the expander
// (BrewDetails), reached on both the mobile card and the desktop sub-row
// (see ADR-0003).
const columns = columnHelper.columns([
  columnHelper.display({
    id: 'dialedIn',
    header: '',
    cell: DialedInCell,
    enableSorting: false,
    meta: { cardHideLabel: true },
  }),
  columnHelper.accessor('coffee.name', {
    header: 'Coffee',
    meta: { cardTitle: true },
  }),
  columnHelper.accessor('grindSetting', {
    header: 'Grind',
    cell: (info) => info.getValue() ?? '-',
    meta: { cardSummary: true, cardSummaryLabel: true },
  }),
  columnHelper.accessor('dose', {
    header: 'Dose',
    cell: (info) => (info.getValue() ? `${info.getValue()}g` : '-'),
    sortFn: (a, b) =>
      Number(a.original.dose ?? 0) - Number(b.original.dose ?? 0),
    meta: { cardSummary: true, cardSummaryLabel: true },
  }),
  columnHelper.accessor('water', {
    header: 'Water',
    cell: (info) => (info.getValue() ? `${info.getValue()}g` : '-'),
    sortFn: (a, b) =>
      Number(a.original.water ?? 0) - Number(b.original.water ?? 0),
    meta: { cardSummary: true, cardSummaryLabel: true },
  }),
  ratioColumn((row: Brew) => row.water),
  columnHelper.accessor('steepTime', {
    header: 'Steep',
    cell: (info) => formatSteepMinutes(info.getValue()),
    meta: { cardSummary: true, cardSummaryLabel: true },
  }),
  columnHelper.display({
    id: 'actions',
    header: '',
    cell: ActionsCell,
    enableSorting: false,
    meta: { cardHideLabel: true },
  }),
  expanderColumn<Brew>(),
])

// The Cold Brew log on /brews. Mirrors the other brew
// sections: a per-coffee dialed-in toggle, the recipe columns, and per-row
// edit/delete actions.
export function ColdBrewBrewsSection() {
  'use no memo'
  const trpc = useTRPC()
  const { data: brews } = useSuspenseQuery(
    trpc.coldBrewBrew.getAll.queryOptions(),
  )

  const [sorting, setSorting] = useState<SortingState>([])
  const [search, setSearch] = useState('')
  const [coffeeId, setCoffeeId] = useState('')
  const expansion = useAccordionExpansion()

  // Unique coffees that actually appear in the log, sorted by name.
  const coffeeOptions = useMemo(
    () =>
      Array.from(
        new Map(brews.map((b) => [b.coffeeId, b.coffee.name])).entries(),
      )
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [brews],
  )

  // Memoized so the filtered array keeps a stable reference between renders
  // (a fresh array each render trips the table's autoReset into a render loop).
  const visibleBrews = useMemo(
    () =>
      brews.filter(
        (b) =>
          (!coffeeId || b.coffeeId === coffeeId) &&
          brewMatchesSearch(search, b, [
            formatBrewRatio(b.dose, b.water),
            b.steepTime,
            formatSteepMinutes(b.steepTime),
          ]),
      ),
    [brews, coffeeId, search],
  )

  const table = useTable({
    features,
    data: visibleBrews,
    columns,
    // Both layouts collapse to the dial-in summary; expansion (accordion)
    // reveals grinder, device, Brew Environment, days off roast and notes via
    // BrewDetails — a card detail region on mobile, a desktop sub-row (ADR-0003).
    state: { sorting, expanded: expansion.expanded },
    onSortingChange: setSorting,
    onExpandedChange: expansion.onExpandedChange,
    enableSorting: false,
    // A Sealed Brew has no settings to reveal.
    // v9 closes open rows whenever data changes, even a refetch with the
    // same rows; v8 only did that for grouped rows.
    autoResetExpanded: false,
    // By id, so an open row stays with its record when rows above it go.
    getRowId: (row) => row.id,
    getRowCanExpand: (row) => !row.original.sealed,
  })

  return (
    <Card className="flex flex-col gap-4 w-full bg-white p-6">
      <div className="flex justify-between items-center w-full">
        <h2 className="text-lg font-semibold">Cold Brew</h2>
        <Link to="/cold-brew/new">
          <Button>
            <Plus />
            Log Brew
          </Button>
        </Link>
      </div>
      {brews.length === 0 ? (
        <BrewsEmptyState
          message="No cold brews yet."
          to="/cold-brew/new"
          linkLabel="Log your first brew"
        />
      ) : (
        <>
          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <CoffeeFilter
              options={coffeeOptions}
              value={coffeeId}
              onChange={setCoffeeId}
            />
            <Input
              placeholder="Filter brews..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1"
            />
          </div>
          <DataTable
            table={table}
            renderSubComponent={(row) =>
              renderBrewDetails(
                row.original,
                brewEnvironmentExtra(row.original.brewEnvironment),
              )
            }
            replaceRow={(row) =>
              row.original.sealed ? <SealedRowNotice /> : null
            }
            rowClassName={(row) =>
              brewLogRowClass(row.original.sealed, row.original.isDialedIn)
            }
          />
        </>
      )}
    </Card>
  )
}
