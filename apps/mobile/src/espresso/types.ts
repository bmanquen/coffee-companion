import type { EspressoShotCursor } from '@coffee-companion/api/lib/espresso'
import type { BrewFilters } from '../brew-filters/types'
import type { PickerOption } from '../ui/picker-session'

export type NamedOption = PickerOption

export type ShotRow = {
  id: string
  coffeeId: string
  coffeeName: string
  roasterName: string | null
  grinderId: string | null
  brewingDeviceId: string | null
  roastDate: string | null
  grindSetting: string | null
  dose: string | null
  yield: string | null
  time: number | null
  sealed: boolean
  isDialedIn: boolean
}

export type ShotCreate = {
  coffeeId: string
  grinderId: string
  brewingDeviceId: string
  roastDate: string | null
  dose: string
  yield: string
  time: number
  grindSetting: string
  notes: string | null
  idempotencyKey: string
}

export type ShotPage = {
  items: Array<ShotRow>
  total: number
  nextCursor: EspressoShotCursor | null
}

export type EspressoCatalog = {
  coffees: Array<NamedOption>
  grinders: Array<NamedOption>
  devices: Array<NamedOption>
  shots: Array<ShotRow>
}

export type EspressoApi = {
  load: () => Promise<EspressoCatalog>
  // signal aborts the request when its query is cancelled.
  listShots: (
    cursor?: EspressoShotCursor | null,
    signal?: AbortSignal,
    filters?: BrewFilters,
  ) => Promise<ShotPage>
  loadPrefill: (coffeeId: string) => Promise<ShotRow | null>
  create: (input: ShotCreate) => Promise<void>
}

const emptyCatalog: EspressoCatalog = {
  coffees: [],
  grinders: [],
  devices: [],
  shots: [],
}

export const idleEspressoApi: EspressoApi = {
  load: () => Promise.resolve(emptyCatalog),
  listShots: () => Promise.resolve({ items: [], total: 0, nextCursor: null }),
  loadPrefill: () => Promise.resolve(null),
  create: () => Promise.reject(new Error('Espresso API is not configured')),
}
