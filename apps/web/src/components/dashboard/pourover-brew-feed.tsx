import { useSuspenseQuery } from '@tanstack/react-query'
import { createColumnHelper } from '@tanstack/react-table'
import {
  dialedInCoffeeColumn,
  renderBrewDetails,
  waterTempExtra,
} from '@/components/brews/brew-details'
import { ratioColumn } from '@/components/brews/brew-ratio'
import { BrewFeed } from '@/components/dashboard/brew-feed'
import { expanderColumn } from '@/components/data-table'
import { useTRPC } from '@/integrations/trpc/react'
import { formatBrewSeconds } from '@/lib/brew'
import type { PouroverBrewWithRelations } from '@/types'
import type { AppFeatures } from '@/components/data-table'

const columnHelper = createColumnHelper<
  AppFeatures,
  PouroverBrewWithRelations
>()

// The dial-in summary (see ADR-0002): coffee identity, the Method Variant, then
// the pour over levers — grind, real weights (dose→water), and brew time.
// Grinder, device, water temp, days off roast and notes live
// in the expander (BrewDetails).
const columns = columnHelper.columns([
  dialedInCoffeeColumn<PouroverBrewWithRelations>(),
  columnHelper.accessor('method.name', {
    header: 'Method',
    cell: (info) => info.getValue(),
    meta: { cardSummary: true },
  }),
  columnHelper.accessor('grindSetting', {
    header: 'Grind',
    meta: { cardSummary: true },
  }),
  columnHelper.accessor('dose', {
    header: 'Dose',
    cell: (info) => `${info.getValue()}g`,
    meta: { cardSummary: true, numeric: true },
  }),
  columnHelper.accessor('water', {
    header: 'Water',
    cell: (info) => `${info.getValue()}g`,
    meta: { cardSummary: true, numeric: true },
  }),
  ratioColumn((row: PouroverBrewWithRelations) => row.water),
  columnHelper.accessor('brewTime', {
    header: 'Brew',
    cell: (info) => formatBrewSeconds(info.getValue()),
    meta: { cardSummary: true, numeric: true },
  }),
  expanderColumn<PouroverBrewWithRelations>(),
])

// The Pour Over tab of the dashboard: the full pour over history as a
// reference-only feed. Loads the method's getAll and hands it to BrewFeed.
export function PouroverBrewFeed() {
  const trpc = useTRPC()
  const { data: brews } = useSuspenseQuery(
    trpc.pouroverBrew.getAll.queryOptions(),
  )

  return (
    <BrewFeed
      brews={brews}
      columns={columns}
      renderDetails={(row) =>
        renderBrewDetails(row.original, waterTempExtra(row.original.waterTemp))
      }
      method="pourover"
      newTo="/pourover/new"
      emptyMessage="No pour over brews yet."
      emptyLinkLabel="Log your first pour over brew"
    />
  )
}
