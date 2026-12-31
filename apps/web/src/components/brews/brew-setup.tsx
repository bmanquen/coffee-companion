import { BREW_DEVICE_TYPE } from '@coffee-companion/api/lib/brew-device-types'
import {
  ADD_A_COFFEE,
  BREW_SETUP_HEADING,
  BREW_SETUP_INTRO,
  brewSetupSteps,
  firstMissingStep,
} from '@coffee-companion/brew-display'
import { useQuery } from '@tanstack/react-query'
import { Link, redirect } from '@tanstack/react-router'
import { ChevronRight, Circle, CircleCheck, Plus } from 'lucide-react'
import { ESPRESSO_COFFEES_STALE_TIME_MS } from '@/hooks/use-espresso-shot-pages'
import { useTRPC } from '@/integrations/trpc/react'
import type {
  BrewSetupMethod,
  BrewSetupStep,
} from '@coffee-companion/brew-display'
import type { QueryClient } from '@tanstack/react-query'
import type { LinkProps } from '@tanstack/react-router'
import type { TRPCOptionsProxy } from '@trpc/tanstack-react-query'
import type { TRPCRouter } from '@coffee-companion/api/trpc/router'

export const SETUP_RETURN = 'setup'

export const SETUP_LOAD_FAILED = "We couldn't load your coffees and gear."

type BrewSetupState =
  | { status: 'pending' }
  | { status: 'failed'; retrying: boolean; retry: () => void }
  | { status: 'ready'; steps: Array<BrewSetupStep> | null }

type SetupLists = {
  coffees: Array<unknown>
  grinders: Array<unknown>
  devices: Array<{ type: { name: string } }>
}

function setupSteps(method: BrewSetupMethod, lists: SetupLists) {
  return brewSetupSteps(method, {
    coffee: lists.coffees.length > 0,
    grinder: lists.grinders.length > 0,
    device: lists.devices.some(
      (device) => device.type.name === BREW_DEVICE_TYPE[method],
    ),
  })
}

export function useBrewSetup(method: BrewSetupMethod): BrewSetupState {
  const trpc = useTRPC()
  const staleTime = ESPRESSO_COFFEES_STALE_TIME_MS
  const coffees = useQuery({ ...trpc.coffee.getAll.queryOptions(), staleTime })
  const grinders = useQuery({ ...trpc.grinder.list.queryOptions(), staleTime })
  const devices = useQuery({
    ...trpc.brewingDevice.list.queryOptions(),
    staleTime,
  })
  const lists = [coffees, grinders, devices]
  if (lists.some((list) => list.isError)) {
    return {
      status: 'failed',
      retrying: lists.some((list) => list.isFetching),
      retry: () => {
        for (const list of lists) {
          if (list.isError) void list.refetch()
        }
      },
    }
  }
  if (!coffees.data || !grinders.data || !devices.data) {
    return { status: 'pending' }
  }
  const steps = setupSteps(method, {
    coffees: coffees.data,
    grinders: grinders.data,
    devices: devices.data,
  })
  return { status: 'ready', steps: firstMissingStep(steps) ? steps : null }
}

export async function redirectToMissingSetup(
  queryClient: QueryClient,
  trpc: TRPCOptionsProxy<TRPCRouter>,
  method: BrewSetupMethod,
) {
  const staleTime = ESPRESSO_COFFEES_STALE_TIME_MS
  const [coffees, grinders, devices] = await Promise.all([
    queryClient.fetchQuery({ ...trpc.coffee.getAll.queryOptions(), staleTime }),
    queryClient.fetchQuery({ ...trpc.grinder.list.queryOptions(), staleTime }),
    queryClient.fetchQuery({
      ...trpc.brewingDevice.list.queryOptions(),
      staleTime,
    }),
  ])
  const missing = firstMissingStep(
    setupSteps(method, { coffees, grinders, devices }),
  )
  if (missing) throw redirect(stepLink(missing, method))
}

function addCoffeeLink() {
  return { to: '/coffees/new', search: { from: SETUP_RETURN } } satisfies Pick<
    LinkProps,
    'to' | 'search'
  >
}

export function AddCoffeeLink() {
  return (
    <Link
      {...addCoffeeLink()}
      className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
    >
      <Plus aria-hidden className="size-4" />
      {ADD_A_COFFEE}
    </Link>
  )
}

function stepLink(step: BrewSetupStep, method: BrewSetupMethod) {
  if (step.id === 'coffee') return addCoffeeLink()
  if (step.id === 'grinder') {
    return {
      to: '/equipment/grinders/new',
      search: { from: SETUP_RETURN },
    } satisfies Pick<LinkProps, 'to' | 'search'>
  }
  return {
    to: '/equipment/brewing-devices/new',
    search: { from: SETUP_RETURN, type: BREW_DEVICE_TYPE[method] },
  } satisfies Pick<LinkProps, 'to' | 'search'>
}

export function BrewSetupChecklist({
  method,
  steps,
}: {
  method: BrewSetupMethod
  steps: Array<BrewSetupStep>
}) {
  return (
    <section
      aria-labelledby="brew-setup-heading"
      className="flex flex-col gap-3 rounded-xl border p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 id="brew-setup-heading" className="text-lg font-semibold">
          {BREW_SETUP_HEADING}
        </h2>
        <p className="text-sm text-muted-foreground">{BREW_SETUP_INTRO}</p>
      </div>
      <ol className="flex flex-col divide-y">
        {steps.map((step) => (
          <li key={step.id}>
            {step.done ? (
              <p className="flex min-h-11 items-center gap-3 px-1 text-muted-foreground">
                <CircleCheck aria-hidden className="size-5 text-primary" />
                <span className="flex-1">{step.label}</span>
                <span className="sr-only">Done</span>
              </p>
            ) : (
              <Link
                {...stepLink(step, method)}
                className="flex min-h-11 items-center gap-3 rounded-md px-1 font-medium hover:bg-accent focus-visible:outline-2"
              >
                <Circle aria-hidden className="size-5 text-muted-foreground" />
                <span className="flex-1">{step.label}</span>
                <ChevronRight
                  aria-hidden
                  className="size-4 text-muted-foreground"
                />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
