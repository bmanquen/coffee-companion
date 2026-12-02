import type { NamedOption } from '../espresso/types'

export type PourOverRow = {
  id: string
  coffeeName: string
  methodName: string
  grindSetting: string | null
  dose: string | null
  water: string | null
  brewTime: number | null
  waterTemp: number | null
  sealed: boolean
}

export type PourOverCreate = {
  coffeeId: string
  methodId: string
  grinderId: string
  brewingDeviceId: string
  roastDate: string | null
  dose: string
  water: string
  brewTime: number
  waterTemp: number
  grindSetting: string
  notes: string | null
}

// What a Coffee's latest unsealed brew carries into a new one.
export type PourOverPrefill = {
  methodId: string | null
  grinderId: string | null
  brewingDeviceId: string | null
  roastDate: string | null
}

export type PourOverCatalog = {
  coffees: Array<NamedOption>
  methods: Array<NamedOption>
  grinders: Array<NamedOption>
  // Pour Over-type devices only; the server refuses any other.
  devices: Array<NamedOption>
}

export type PourOverPage = { items: Array<PourOverRow>; total: number }

export type PourOverApi = {
  list: (offset: number, signal?: AbortSignal) => Promise<PourOverPage>
  catalog: () => Promise<PourOverCatalog>
  latest: (coffeeId: string) => Promise<PourOverPrefill | null>
  addMethod: (name: string) => Promise<NamedOption>
  create: (input: PourOverCreate) => Promise<void>
}

export const idlePourOverApi: PourOverApi = {
  list: () => Promise.resolve({ items: [], total: 0 }),
  catalog: () =>
    Promise.resolve({ coffees: [], methods: [], grinders: [], devices: [] }),
  latest: () => Promise.resolve(null),
  addMethod: () => Promise.reject(new Error('Pour Over API is not configured')),
  create: () => Promise.reject(new Error('Pour Over API is not configured')),
}
