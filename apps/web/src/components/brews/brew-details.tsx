import {
  coffeeOptionLabel,
  coffeeRoaster,
} from '@coffee-companion/brew-display'
import { createColumnHelper } from '@tanstack/react-table'
import { Crosshair } from 'lucide-react'
import { SealedBrewNotice } from '@/components/brews/sealed-brew-notice'
import { sealedRowClass } from '@/components/brews/sealed-row'
import { DetailList } from '@/components/detail-list'
import { daysOffRoast as computeDaysOffRoast } from '@/lib/brew'
import type { DetailRow } from '@/components/detail-list'
import type { AppFeatures } from '@/components/data-table'

export function brewLogRowClass(sealed: boolean, isDialedIn: boolean) {
  if (sealed) return sealedRowClass
  if (isDialedIn) return 'bg-primary/10 hover:bg-primary/15'
  return undefined
}

// The expandable detail region shared by every brew surface — the dashboard
// feeds and the Brews-page method sections alike — revealed when a card or a
// desktop table row is expanded (see ADR-0003: desktop tables mirror the card's
// summary/expander split). Holds the fields demoted out of the minimal summary:
// grinder, device, days off roast, notes, and the one method-specific `extra`
// slot (Water temp for pour over/french press, Environment for cold brew;
// espresso and aeropress omit it). The dial-in summary already carries grind,
// weights and time (see ADR-0002), so none of those repeat here.
// `daysOffRoast` undefined -> its row is hidden.
export function BrewDetails({
  grinder,
  device,
  extra,
  daysOffRoast,
  notes,
}: {
  grinder: { name: string; brand: string } | null
  device: { name: string; brand: string } | null
  extra?: { label: string; value: string }
  daysOffRoast?: number | null
  notes: string | null
}) {
  const rows: Array<DetailRow> = [
    { label: 'Grinder', value: gearLabel(grinder), fullWidth: true },
    { label: 'Device', value: gearLabel(device), fullWidth: true },
    ...(extra ? [{ label: extra.label, value: extra.value }] : []),
    ...(daysOffRoast !== undefined
      ? [
          {
            label: 'Days off roast',
            value: daysOffRoast != null ? `${daysOffRoast}d` : null,
          },
        ]
      : []),
  ]

  return <DetailList rows={rows} notes={notes} />
}

// A legacy Brew may point at gear the reader cannot see; the API returns it as
// null, which is missing data, not Sealing.
function gearLabel(gear: { name: string; brand: string } | null) {
  if (!gear) return null
  return (
    <>
      <span>{gear.name}</span>
      <span className="hidden lg:inline"> (</span>
      <span className="block text-muted-foreground lg:inline lg:text-foreground">
        {gear.brand}
      </span>
      <span className="hidden lg:inline">)</span>
    </>
  )
}

// The data a brew detail sub-row reads, kept structural so any surface's row type
// (the Brews-page sections' narrow types and the dashboard feeds' *WithRelations)
// satisfies it without adaptation.
type BrewDetailData = {
  grinder: { name: string; brand: string } | null
  brewingDevice: { name: string; brand: string } | null
  roastDate: string | null
  brewedOn: string
  notes: string | null
  sealed?: boolean
}

// Renders a brew's shared detail sub-row from any surface — a Brews-page section
// or a dashboard feed. Centralises the grinder/device/days-off-roast/notes wiring
// that is identical everywhere; `extra` carries the method's odd-one-out lever
// (build it with waterTempExtra / brewEnvironmentExtra below).
export function renderBrewDetails(
  brew: BrewDetailData,
  extra?: { label: string; value: string },
) {
  // A Sealed Brew has no settings to reveal, so the detail region carries the
  // way to reopen it instead.
  if (brew.sealed) {
    return <SealedBrewNotice />
  }

  return (
    <BrewDetails
      grinder={brew.grinder}
      device={brew.brewingDevice}
      extra={extra}
      daysOffRoast={computeDaysOffRoast(brew.roastDate, brew.brewedOn)}
      notes={brew.notes}
    />
  )
}

// The Water temp lever (pour over / french press) — shown only when recorded.
export function waterTempExtra(waterTemp: number | null) {
  return waterTemp != null
    ? { label: 'Water temp', value: `${waterTemp}°C` }
    : undefined
}

// The Brew Environment lever (cold brew) — shown only when recorded.
export function brewEnvironmentExtra(brewEnvironment: string | null) {
  return brewEnvironment
    ? { label: 'Brew Environment', value: brewEnvironment }
    : undefined
}

// The "Coffee" column shared by the recent dashboard cards, prefixing the coffee
// name with a dialed-in crosshair icon. (The dialed-in cards use a plain coffee
// column, since every row there is dialed in.)
export function dialedInCoffeeColumn<
  T extends {
    isDialedIn: boolean
    coffee: { name: string; roaster?: { name: string | null } | null }
  },
>() {
  return createColumnHelper<AppFeatures, T>().accessor(
    (row) => coffeeOptionLabel(row.coffee),
    {
      id: 'coffee',
      header: 'Coffee',
      cell: (info) => (
        <>
          {info.row.original.isDialedIn && (
            <Crosshair
              aria-label="Dialed in"
              className="mr-1.5 inline h-4 w-4 align-[-3px] text-primary"
            />
          )}
          <CoffeeName coffee={info.row.original.coffee} />
        </>
      ),
      meta: { cardTitle: true },
    },
  )
}

export function CoffeeName({
  coffee,
}: {
  coffee: Parameters<typeof coffeeOptionLabel>[0]
}) {
  const roaster = coffeeRoaster(coffee)
  return (
    <>
      {coffee.name}
      {roaster && <span className="max-lg:hidden"> · {roaster}</span>}
    </>
  )
}
