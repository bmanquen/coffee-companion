import { makeBrewingDevice, makeCoffee, makeGrinder } from './factories'
import type { QueryClient } from '@tanstack/react-query'
import type { createTestProviders } from './providers'

type Trpc = ReturnType<typeof createTestProviders>['trpc']

const DEVICE_TYPES = [
  'Espresso',
  'Pour Over',
  'French Press',
  'AeroPress',
  'Cold Brew',
]

export function seedBrewSetup(
  queryClient: QueryClient,
  trpc: Trpc,
  {
    coffees = [makeCoffee()],
    grinders = [makeGrinder()],
    deviceTypes = DEVICE_TYPES,
  }: {
    coffees?: Array<ReturnType<typeof makeCoffee>>
    grinders?: Array<ReturnType<typeof makeGrinder>>
    deviceTypes?: Array<string>
  } = {},
) {
  queryClient.setQueryData(trpc.coffee.getAll.queryKey(), coffees)
  queryClient.setQueryData(trpc.grinder.list.queryKey(), grinders)
  queryClient.setQueryData(
    trpc.brewingDevice.list.queryKey(),
    deviceTypes.map((name, index) => {
      const device = makeBrewingDevice({ id: `d${index}`, typeId: `t${index}` })
      return { ...device, type: { ...device.type, id: `t${index}`, name } }
    }),
  )
}
