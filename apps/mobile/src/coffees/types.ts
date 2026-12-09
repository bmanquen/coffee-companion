import type { SearchableCoffee } from '@coffee-companion/brew-display'

type Named = { name: string } | null

export type CoffeeRow = Omit<SearchableCoffee, 'origins'> & {
  id: string
  roasterId: string | null
  roastLevelId: string | null
  origins: ReadonlyArray<{
    countryId: string
    regionId: string | null
    processId: string | null
    country: Named
    region: Named
    process: Named
  }>
  isDialedIn: boolean
}

export type BrewMethod =
  'Espresso' | 'Pour Over' | 'AeroPress' | 'French Press' | 'Cold Brew'

// One Brew of any method, as the Coffee's detail lists it. A Sealed Brew
// arrives from the server with these settings already blanked.
export type BrewRow = BrewRecipe & {
  id: string
  createdAt: Date
  isDialedIn: boolean
  brewingDeviceId: string | null
}

export type BrewRecipe = {
  method: BrewMethod
  sealed: boolean
  grindSetting: string | null
  dose: string | null
  // Espresso's yield, or the other methods' water.
  output: string | null
  // Whole seconds, except Cold Brew's whole minutes, as each table stores it.
  time: number | null
}

export type Lookup = { id: string; name: string }

// The pick-lists a Coffee is built from: the app-wide defaults and the user's own.
export type LookupKind = 'roaster' | 'roastLevel' | 'country' | 'process'
export type CoffeeLookups = Record<LookupKind, Array<Lookup>>

export type CoffeeSave = {
  // Present when editing.
  id?: string
  name: string
  roasterId: string
  roastLevelId: string
  notes: string | null
  origins: Array<{
    countryId: string
    regionId: string | null
    processId: string | null
  }>
}

export type CoffeesApi = {
  list: () => Promise<Array<CoffeeRow>>
  // Newest first, across every Brewing Method. signal aborts every request
  // when its query is cancelled.
  listBrews: (coffeeId: string, signal?: AbortSignal) => Promise<Array<BrewRow>>
  lookups: () => Promise<CoffeeLookups>
  regions: (countryId: string) => Promise<Array<Lookup>>
  addLookup: (kind: LookupKind, name: string) => Promise<Lookup>
  addRegion: (countryId: string, name: string) => Promise<Lookup>
  save: (coffee: CoffeeSave) => Promise<void>
}

const noLookups: CoffeeLookups = {
  roaster: [],
  roastLevel: [],
  country: [],
  process: [],
}
const offline = () => Promise.reject(new Error('Not connected'))

export const idleCoffeesApi: CoffeesApi = {
  list: () => Promise.resolve([]),
  listBrews: () => Promise.resolve([]),
  lookups: () => Promise.resolve(noLookups),
  regions: () => Promise.resolve([]),
  addLookup: offline,
  addRegion: offline,
  save: offline,
}
