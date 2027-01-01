import {
  coffeeOptionLabel,
  coffeeRoaster,
} from '@coffee-companion/brew-display'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  createColumnHelper,
  createExpandedRowModel,
  createSortedRowModel,
  useTable,
} from '@tanstack/react-table'
import { Pencil, Plus } from 'lucide-react'
import { createContext, useContext, useState } from 'react'
import {
  CoffeeName,
  brewLogRowClass,
  renderBrewDetails,
} from '@/components/brews/brew-details'
import { ratioColumn } from '@/components/brews/brew-ratio'
import { BrewsEmptyState } from '@/components/brews/brews-empty-state'
import { DeleteBrewDialog } from '@/components/brews/delete-brew-dialog'
import { BrewDialedInCell } from '@/components/brews/dialed-in-toggle-cell'
import { EspressoShotPager } from '@/components/brews/espresso-shot-pager'
import { CoffeeFilter } from '@/components/coffee-filter'
import { SealedRowNotice } from '@/components/brews/sealed-row'
import {
  DataTable,
  expanderColumn,
  withRowModels,
} from '@/components/data-table'
import { useAccordionExpansion } from '@/hooks/use-accordion-expansion'
import { Button } from '@/components/ui/button'
import { PageCard } from '@/components/page-card'
import { Input } from '@/components/ui/input'
import { invalidateDeviceDialedInQueries } from '@/hooks/use-device-dialed-in'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useEspressoCoffeeFilter } from '@/hooks/use-espresso-coffee-filter'
import {
  ESPRESSO_COFFEES_LOAD_FAILED,
  ESPRESSO_LOADING_SHOTS,
  ESPRESSO_SHOT_FILTER_DEBOUNCE_MS,
  ESPRESSO_SHOT_Q_MAX,
  refreshEspressoShotReads,
  useEspressoShotPages,
} from '@/hooks/use-espresso-shot-pages'
import { useTRPC } from '@/integrations/trpc/react'
import type { CellContext, SortingState } from '@tanstack/react-table'
import type { AppFeatures } from '@/components/data-table'
import type { ReactNode } from 'react'

const features = withRowModels({
  expandedRowModel: createExpandedRowModel(),
  sortedRowModel: createSortedRowModel(),
})

type Shot = {
  id: string
  coffeeId: string
  brewingDeviceId: string | null
  isDialedIn: boolean
  roastDate: string | null
  brewedOn: string
  createdAt: Date
  dose: string | null
  yield: string | null
  time: number | null
  grindSetting: string | null
  notes: string | null
  coffee: { name: string; roaster?: { name: string | null } | null }
  grinder: { name: string; brand: string } | null
  brewingDevice: { name: string; brand: string; type: { name: string } } | null
  sealed: boolean
}

const columnHelper = createColumnHelper<AppFeatures, Shot>()

const RemoveShotContext = createContext<(shotId: string) => void>(() => {})

function DialedInCell({ row }: CellContext<AppFeatures, Shot, unknown>) {
  return <BrewDialedInCell brewingMethod="espresso" brew={row.original} />
}

function ActionsCell({ row }: CellContext<AppFeatures, Shot, unknown>) {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const removeShot = useContext(RemoveShotContext)
  const deleteShot = useMutation(
    trpc.espressoShot.delete.mutationOptions({
      onSuccess: async (_deleted, shotId) => {
        // An in-flight page would write its pre-delete snapshot back.
        await queryClient.cancelQueries(
          trpc.espressoShot.getRecent.infiniteQueryFilter(),
        )
        removeShot(shotId)
        void refreshEspressoShotReads(queryClient, trpc)
        queryClient.invalidateQueries(trpc.coffee.getAll.queryOptions())
        invalidateDeviceDialedInQueries(queryClient, trpc)
      },
    }),
  )

  const shot = row.original

  return (
    <div className="flex items-center justify-end gap-1">
      <Link to="/espresso/$shotId/edit" params={{ shotId: shot.id }}>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label="Edit shot"
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </Link>
      <DeleteBrewDialog
        noun="shot"
        coffeeName={coffeeOptionLabel(shot.coffee)}
        isPending={deleteShot.isPending}
        onDelete={() => deleteShot.mutate(shot.id)}
      />
    </div>
  )
}

// The dial-in summary (see ADR-0002): coffee identity, then the levers you turn
// dialing in — Grind · Dose · Yield · Time. Grinder, device, days off roast and
// notes are demoted to the expander (BrewDetails), reached on both the mobile
// card and the desktop sub-row (see ADR-0003). The leading dialed-in toggle is a
// cardHideLabel control, trailing edit/delete are cardActions, and the chevron
// is desktop-only.
const columns = columnHelper.columns([
  columnHelper.display({
    id: 'dialedIn',
    header: 'Dialed-in',
    cell: DialedInCell,
    enableSorting: false,
    meta: { cardHideLabel: true },
  }),
  columnHelper.accessor((row) => coffeeOptionLabel(row.coffee), {
    id: 'coffee',
    header: 'Coffee',
    cell: (info) => <CoffeeName coffee={info.row.original.coffee} />,
    meta: { cardTitle: true },
  }),
  columnHelper.accessor('grindSetting', {
    header: 'Grind',
    meta: { cardSummary: true },
  }),
  columnHelper.accessor('dose', {
    header: 'Dose',
    cell: (info) => `${info.getValue()}g`,
    sortFn: (a, b) =>
      Number(a.original.dose ?? 0) - Number(b.original.dose ?? 0),
    meta: { cardSummary: true, numeric: true },
  }),
  columnHelper.accessor('yield', {
    header: 'Yield',
    cell: (info) => `${info.getValue()}g`,
    sortFn: (a, b) =>
      Number(a.original.yield ?? 0) - Number(b.original.yield ?? 0),
    meta: { cardSummary: true, numeric: true },
  }),
  ratioColumn((row: Shot) => row.yield),
  columnHelper.accessor('time', {
    header: 'Time',
    cell: (info) => `${info.getValue()}s`,
    meta: { cardSummary: true, numeric: true },
  }),
  columnHelper.display({
    id: 'actions',
    header: '',
    cell: ActionsCell,
    enableSorting: false,
    meta: { cardActions: true },
  }),
  expanderColumn<Shot>(),
])

// The Espresso brew log on /brews. Mirrors the equipment
// page's section components (heading + add button + filters + table).
export function EspressoBrewsSection({ picker }: { picker: ReactNode }) {
  'use no memo'
  const { coffeesQuery, coffees, coffeeOptions, coffeeId, setCoffeeId } =
    useEspressoCoffeeFilter()
  const [sorting, setSorting] = useState<SortingState>([])
  const [q, setQ] = useState('')
  const expansion = useAccordionExpansion()
  const debouncedQ = useDebouncedValue(q, ESPRESSO_SHOT_FILTER_DEBOUNCE_MS)
  const filtering = Boolean(coffeeId || debouncedQ.trim())
  const {
    items: shots,
    hasMore,
    loadingMore,
    loadMore,
    loadMoreError,
    loading,
    loadError,
    stale,
    retry,
    removeShot,
  } = useEspressoShotPages({
    coffeeId: coffeeId || undefined,
    q: debouncedQ.trim() || undefined,
  })

  const table = useTable({
    features,
    data: shots,
    columns,
    // Both layouts collapse to the dial-in summary; expansion (accordion)
    // reveals grinder, device, days off roast and notes via BrewDetails — a
    // card detail region on mobile, a desktop sub-row (see ADR-0003).
    state: { sorting, expanded: expansion.expanded },
    onSortingChange: setSorting,
    onExpandedChange: expansion.onExpandedChange,
    enableSorting: false,
    getRowId: (shot) => shot.id,
    // A Sealed Brew has no settings to reveal.
    // v9 closes open rows whenever data changes, even a refetch with the
    // same rows; v8 only did that for grouped rows.
    autoResetExpanded: false,
    getRowCanExpand: (row) => !row.original.sealed,
  })

  return (
    <RemoveShotContext.Provider value={removeShot}>
      <PageCard>
        <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:flex-nowrap">
          {picker}
          <Link to="/espresso/new">
            <Button>
              <Plus />
              Log Shot
            </Button>
          </Link>
        </div>
        <div className="flex w-full flex-col gap-2 sm:flex-row">
          {/* Cached coffees stay pickable while a failed refresh is retried. */}
          {coffeesQuery.isError && coffees.length === 0 ? null : (
            <CoffeeFilter
              options={coffeeOptions}
              value={coffeeId}
              onChange={setCoffeeId}
            />
          )}
          {coffeesQuery.isError ? (
            <div className="flex flex-col gap-2">
              <p role="alert">{ESPRESSO_COFFEES_LOAD_FAILED}</p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void coffeesQuery.refetch()
                }}
              >
                Try again
              </Button>
            </div>
          ) : null}
          <Input
            placeholder="Filter shots..."
            value={q}
            maxLength={ESPRESSO_SHOT_Q_MAX}
            onChange={(e) => setQ(e.target.value)}
            className="flex-1"
          />
        </div>
        {loading ? (
          <p role="status">{ESPRESSO_LOADING_SHOTS}</p>
        ) : (
          <>
            {loadError ? (
              <div className="flex flex-col gap-2">
                <p role="alert">{loadError}</p>
                <Button type="button" variant="outline" onClick={retry}>
                  Try again
                </Button>
              </div>
            ) : null}
            {shots.length === 0 && !filtering && !loadError ? (
              <BrewsEmptyState
                method="espresso"
                message="No espresso shots yet."
                to="/espresso/new"
                linkLabel="Log your first shot"
              />
            ) : shots.length === 0 && loadError ? null : (
              <>
                <div
                  aria-busy={stale || undefined}
                  className={stale ? 'opacity-60' : undefined}
                >
                  <DataTable
                    table={table}
                    renderSubComponent={(row) =>
                      renderBrewDetails(row.original)
                    }
                    renderCardSubtitle={(row) =>
                      coffeeRoaster(row.original.coffee)
                    }
                    replaceRow={(row) =>
                      row.original.sealed ? <SealedRowNotice /> : null
                    }
                    rowClassName={(row) =>
                      brewLogRowClass(
                        row.original.sealed,
                        row.original.isDialedIn,
                      )
                    }
                  />
                </div>
                <EspressoShotPager
                  hasMore={hasMore}
                  loadingMore={loadingMore}
                  loadMoreError={loadMoreError}
                  loadMore={loadMore}
                />
              </>
            )}
          </>
        )}
      </PageCard>
    </RemoveShotContext.Provider>
  )
}
