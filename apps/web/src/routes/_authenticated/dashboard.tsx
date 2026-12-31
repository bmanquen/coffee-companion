import { useInfiniteQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { H1 } from '@/components/typography/h1'
import { EspressoBrewFeed } from '@/components/dashboard/espresso-brew-feed'
import { PouroverBrewFeed } from '@/components/dashboard/pourover-brew-feed'
import { FrenchpressBrewFeed } from '@/components/dashboard/frenchpress-brew-feed'
import { AeropressBrewFeed } from '@/components/dashboard/aeropress-brew-feed'
import { ColdBrewBrewFeed } from '@/components/dashboard/cold-brew-brew-feed'
import { MethodPicker } from '@/components/dashboard/method-picker'
import {
  dashboardMethods,
  isDashboardMethod,
  resolveSelectedMethod,
} from '@/components/dashboard/methods'
import {
  ESPRESSO_COFFEES_STALE_TIME_MS,
  espressoShotInfiniteOptions,
} from '@/hooks/use-espresso-shot-pages'
import { useTRPC } from '@/integrations/trpc/react'
import type {
  DashboardMethod,
  MethodFeed,
} from '@/components/dashboard/methods'

export const Route = createFileRoute('/_authenticated/dashboard')({
  // The selected method lives in the URL so it survives reload/back and can be
  // deep-linked. Anything not a known method is dropped, so a stale or malformed
  // link falls back to the most-recent default rather than a broken screen.
  validateSearch: (
    search: Record<string, unknown>,
  ): { method?: DashboardMethod } => {
    const method = typeof search.method === 'string' ? search.method : undefined
    return isDashboardMethod(method) ? { method } : {}
  },
  // Warm every tab so selecting one renders server-side instead of flashing a spinner.
  loader: async ({ context }) => {
    const staleTime = ESPRESSO_COFFEES_STALE_TIME_MS
    void context.queryClient
      .prefetchQuery({
        ...context.trpc.coffee.getAll.queryOptions(),
        staleTime,
      })
      .catch(() => {})
    void context.queryClient
      .prefetchQuery({ ...context.trpc.grinder.list.queryOptions(), staleTime })
      .catch(() => {})
    void context.queryClient
      .prefetchQuery({
        ...context.trpc.brewingDevice.list.queryOptions(),
        staleTime,
      })
      .catch(() => {})
    // Like the Brews loader: a warm cache keeps its pages rather than
    // refetching every loaded one.
    void context.queryClient
      .ensureInfiniteQueryData(espressoShotInfiniteOptions(context.trpc))
      .catch(() => {})
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.pouroverBrew.getAll.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.frenchpressBrew.getAll.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.aeropressBrew.getAll.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.coldBrewBrew.getAll.queryOptions(),
      ),
    ])
  },
  component: DashboardContainer,
})

// Router-aware wiring for the dashboard: reads the selected method from the URL
// (falling back to the most-recent Brew), and writes it back on selection. Owns
// the search param so the Dashboard component below stays router-free and easy
// to test. The per-method feeds are warmed in the loader; the queries here just
// supply the recency fallback when no method is in the URL.
export function DashboardContainer() {
  const trpc = useTRPC()
  const espressoQuery = useInfiniteQuery(espressoShotInfiniteOptions(trpc))
  // A delete can empty page one while a later cached page still has shots.
  const espresso =
    espressoQuery.data?.pages.find((page) => page.items.length > 0)?.items ?? []
  const { data: pourover } = useSuspenseQuery(
    trpc.pouroverBrew.getAll.queryOptions(),
  )
  const { data: frenchpress } = useSuspenseQuery(
    trpc.frenchpressBrew.getAll.queryOptions(),
  )
  const { data: aeropress } = useSuspenseQuery(
    trpc.aeropressBrew.getAll.queryOptions(),
  )
  const { data: coldbrew } = useSuspenseQuery(
    trpc.coldBrewBrew.getAll.queryOptions(),
  )

  const { method } = Route.useSearch()
  const navigate = Route.useNavigate()

  const feeds: Array<MethodFeed> = [
    {
      method: 'espresso',
      brews: espresso,
      // Until a page has loaded, an empty list is not "No brews yet". A failed
      // refresh keeps the recency of the page already loaded.
      ...(espressoQuery.data
        ? {}
        : { status: espressoQuery.isError ? 'failed' : 'loading' }),
    },
    { method: 'pourover', brews: pourover },
    { method: 'frenchpress', brews: frenchpress },
    { method: 'aeropress', brews: aeropress },
    { method: 'coldbrew', brews: coldbrew },
  ]

  // Recency needs the espresso page. Until it settles — and while a load that
  // never succeeded still owes a retry — hold Espresso so Pour Over cannot
  // hide it. A failed refresh of a page already shown keeps the feed chosen
  // from that page.
  const selectedMethod = isDashboardMethod(method)
    ? method
    : espressoQuery.isPending || (espressoQuery.isError && !espressoQuery.data)
      ? 'espresso'
      : resolveSelectedMethod(undefined, feeds)

  return (
    <Dashboard
      selectedMethod={selectedMethod}
      onSelectMethod={(next) => navigate({ search: { method: next } })}
      // Filtering, paging, or opening a shot in Espresso chooses it, so a late
      // recency result cannot switch the feed away from what the user has.
      onChooseEspresso={
        isDashboardMethod(method)
          ? undefined
          : () => navigate({ search: { method: 'espresso' }, replace: true })
      }
      feeds={feeds}
      now={new Date()}
    />
  )
}

// The dashboard is method-first: a picker over one per-method Brew feed. The
// picker lists every method (see MethodPicker), and the selected one renders its
// own method's reference-only feed. Driven entirely by props — the selected
// method, a callback to change it, the feeds behind the picker rows, and `now`
// for relative times — so it holds no router or query state and renders bare in
// tests.
export function Dashboard({
  selectedMethod,
  onSelectMethod,
  onChooseEspresso,
  feeds,
  now,
}: {
  selectedMethod: DashboardMethod
  onSelectMethod: (method: DashboardMethod) => void
  onChooseEspresso?: () => void
  feeds: Array<MethodFeed>
  now: Date
}) {
  const selected = dashboardMethods.find((m) => m.value === selectedMethod)
  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto gap-8">
      <H1>Dashboard</H1>
      <Card className="flex flex-col gap-4 w-full bg-white p-6">
        <div className="flex w-full items-center justify-between gap-3">
          <MethodPicker
            selectedMethod={selectedMethod}
            onSelectMethod={onSelectMethod}
            feeds={feeds}
            now={now}
          />
          {selected && (
            <Link to={selected.newTo}>
              <Button>
                <Plus />
                {selected.logLabel}
              </Button>
            </Link>
          )}
        </div>
        {selectedMethod === 'espresso' && (
          <EspressoBrewFeed onChoose={onChooseEspresso} />
        )}
        {selectedMethod === 'pourover' && <PouroverBrewFeed />}
        {selectedMethod === 'frenchpress' && <FrenchpressBrewFeed />}
        {selectedMethod === 'aeropress' && <AeropressBrewFeed />}
        {selectedMethod === 'coldbrew' && <ColdBrewBrewFeed />}
      </Card>
    </div>
  )
}
