import type { BrewFilters } from '../brew-filters/types'
import type { NamedOption } from '../espresso/types'
import type { BrewEnvironment } from './copy'

// One brew of a method with dose, water and a time: Pour Over (brew time),
// French Press, AeroPress and Cold Brew (steep time).
export type MethodBrewRow = {
  id: string
  coffeeName: string
  roasterName: string | null
  methodName: string
  brewingDeviceId: string | null
  grindSetting: string | null
  dose: string | null
  water: string | null
  time: number | null
  sealed: boolean
  isDialedIn: boolean
}

export type MethodBrewCreate = {
  coffeeId: string
  // Empty for Cold Brew, which has no method.
  methodId: string
  grinderId: string
  brewingDeviceId: string
  roastDate: string | null
  dose: string
  water: string
  time: number
  // Null for AeroPress and Cold Brew, which have no water temp.
  waterTemp: number | null
  // Cold Brew's only; null for the other methods.
  brewEnvironment: BrewEnvironment | null
  grindSetting: string
  notes: string | null
}

// What a Coffee's latest unsealed brew carries into a new one.
export type MethodBrewPrefill = {
  methodId: string | null
  grinderId: string | null
  brewingDeviceId: string | null
  roastDate: string | null
}

export type MethodBrewCatalog = {
  coffees: Array<NamedOption>
  methods: Array<NamedOption>
  grinders: Array<NamedOption>
  // Devices of this method's type only; the server refuses any other.
  devices: Array<NamedOption>
}

export type MethodBrewPage = { items: Array<MethodBrewRow>; total: number }

export type MethodBrewApi = {
  list: (
    offset: number,
    signal?: AbortSignal,
    filters?: BrewFilters,
  ) => Promise<MethodBrewPage>
  catalog: () => Promise<MethodBrewCatalog>
  latest: (coffeeId: string) => Promise<MethodBrewPrefill | null>
  addMethod: (name: string) => Promise<NamedOption>
  create: (input: MethodBrewCreate) => Promise<void>
}

export const idleMethodBrewApi: MethodBrewApi = {
  list: () => Promise.resolve({ items: [], total: 0 }),
  catalog: () =>
    Promise.resolve({ coffees: [], methods: [], grinders: [], devices: [] }),
  latest: () => Promise.resolve(null),
  addMethod: () => Promise.reject(new Error('Brew API is not configured')),
  create: () => Promise.reject(new Error('Brew API is not configured')),
}
