import { calendarDateFromLocalDate } from '@coffee-companion/api/lib/calendar-date'
import {
  ESPRESSO_SHOT_PAGE_SIZE,
  ESPRESSO_SHOT_Q_MAX,
} from '@coffee-companion/api/lib/espresso'
import {
  brewMatchesSearch,
  coffeeOptionLabel,
  coffeeRoaster,
  formatBrewSeconds,
  formatSteepMinutes,
} from '@coffee-companion/brew-display'
import { createTRPCClient, httpBatchLink } from '@trpc/client'
import { Linking } from 'react-native'
import superjson from 'superjson'
import { isAeropressDevice } from '@coffee-companion/api/lib/aeropress'
import { isColdBrewDevice } from '@coffee-companion/api/lib/cold-brew'
import { isFrenchPressDevice } from '@coffee-companion/api/lib/frenchpress'
import { isPourOverDevice } from '@coffee-companion/api/lib/pourover'
import { storeSubscriptionsUrl } from '@coffee-companion/api/lib/plan'
import { getSessionCookie, reportDataRefused } from './auth/auth-client'
import { SELECT_BREW_ENVIRONMENT_ERROR } from './method-brew/copy'
import { apiBaseUrl } from './auth/config'
import { espressoDevicesFrom, gearOption } from './espresso/devices'
import {
  buyPackage,
  restoreStorePurchases,
  storeOffer,
} from './account/purchases'
import type {
  MethodBrewApi,
  MethodBrewCatalog,
  MethodBrewPage,
  MethodBrewPrefill,
  MethodBrewRow,
} from './method-brew/types'
import type { SearchableBrew } from '@coffee-companion/brew-display'
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server'
import type { TRPCRouter } from '@coffee-companion/api/trpc/router'
import type { BrewMethod, BrewRow, CoffeesApi } from './coffees/types'
import type { AccountApi } from './account/types'
import type { BrewDetail, BrewDetailApi, BrewGear } from './brew-detail/types'
import type { BrewCoffeeIdsApi, BrewFilters } from './brew-filters/types'
import type { DialedInApi } from './dialed-in/types'
import type { EquipmentApi } from './equipment/types'
import type {
  EspressoApi,
  EspressoCatalog,
  ShotCreate,
  ShotPage,
  ShotRow,
} from './espresso/types'

type RouterOutputs = inferRouterOutputs<TRPCRouter>
type ShotCreateInput = inferRouterInputs<TRPCRouter>['espressoShot']['create']
type ShotRecord = RouterOutputs['espressoShot']['getRecent']['items'][number]

async function sessionHeaders(): Promise<Record<string, string>> {
  const cookie = await getSessionCookie()
  return cookie ? { cookie } : {}
}

export const REQUEST_TIMEOUT_MS = 30_000

// A lost response would otherwise leave a save busy forever with no retry.
function fetchWithTimeout(url: RequestInfo | URL, init?: RequestInit) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  const caller = init?.signal
  if (caller?.aborted) controller.abort()
  const onAbort = () => controller.abort()
  caller?.addEventListener('abort', onAbort, { once: true })
  return fetch(url, {
    ...init,
    credentials: 'omit',
    signal: controller.signal,
  })
    .then((response) => {
      if (response.status === 401) reportDataRefused()
      return response
    })
    .finally(() => {
      clearTimeout(timer)
      caller?.removeEventListener('abort', onAbort)
    })
}

function toShotRow(shot: ShotRecord): ShotRow {
  return {
    id: shot.id,
    coffeeId: shot.coffeeId,
    coffeeName: shot.coffee.name,
    roasterName: coffeeRoaster(shot.coffee) ?? null,
    grinderId: shot.grinderId,
    brewingDeviceId: shot.brewingDeviceId,
    roastDate: shot.roastDate,
    grindSetting: shot.grindSetting,
    dose: shot.dose,
    yield: shot.yield,
    time: shot.time,
    sealed: shot.sealed,
    isDialedIn: shot.isDialedIn,
  }
}

function createClient() {
  return createTRPCClient<TRPCRouter>({
    links: [
      httpBatchLink({
        url: `${apiBaseUrl()}/api/trpc`,
        transformer: superjson,
        headers: sessionHeaders,
        fetch: fetchWithTimeout,
      }),
    ],
  })
}

export function createLiveEspressoApi(): EspressoApi {
  const client = createClient()

  return {
    async load(): Promise<EspressoCatalog> {
      const [coffees, grinders, devices] = await Promise.all([
        client.coffee.getAll.query(),
        client.grinder.list.query(),
        client.brewingDevice.list.query(),
      ])
      return {
        coffees: coffees.map((coffee) => ({
          id: coffee.id,
          name: coffee.name,
          label: coffeeOptionLabel(coffee),
          detail: coffeeRoaster(coffee),
        })),
        grinders: grinders.map(gearOption),
        devices: espressoDevicesFrom(devices),
        shots: [],
      }
    },
    async listShots(
      cursor?: ShotPage['nextCursor'],
      signal?: AbortSignal,
      filters?: BrewFilters,
    ): Promise<ShotPage> {
      const q = searchOf(filters)
      const page = await client.espressoShot.getRecent.query(
        {
          limit: ESPRESSO_SHOT_PAGE_SIZE,
          ...(cursor ? { cursor } : {}),
          ...pageFilters(filters),
          ...(q ? { q: q.slice(0, ESPRESSO_SHOT_Q_MAX) } : {}),
        },
        { signal },
      )
      return {
        items: page.items.map(toShotRow),
        total: page.total,
        nextCursor: page.nextCursor,
      }
    },
    async loadPrefill(coffeeId: string): Promise<ShotRow | null> {
      const shot = await client.espressoShot.getLatestUnsealed.query({
        coffeeId,
      })
      return shot ? toShotRow(shot) : null
    },
    async create(input: ShotCreate): Promise<void> {
      const payload: ShotCreateInput = {
        ...input,
        brewedOn: calendarDateFromLocalDate(new Date()),
      }
      await client.espressoShot.create.mutate(payload)
    },
  }
}

function searchOf(filters?: BrewFilters) {
  return filters?.search.trim() ?? ''
}

function pageFilters(filters?: BrewFilters) {
  return {
    ...(filters?.coffeeId ? { coffeeId: filters.coffeeId } : {}),
    ...(filters?.dialedInOnly ? { dialedIn: true } : {}),
  }
}

export const METHOD_BREW_PAGE_SIZE = 20

type MethodBrewRecord = {
  id: string
  coffeeId: string
  coffee: Parameters<typeof coffeeOptionLabel>[0]
  // Cold Brew brews have no method.
  method?: { name: string } | null
  methodId?: string | null
  grinderId: string | null
  brewingDeviceId: string | null
  roastDate: string | null
  grindSetting: string | null
  dose: string | null
  water: string | null
  sealed: boolean
  isDialedIn: boolean
}

const toMethodBrewRow = (
  brew: Pick<
    MethodBrewRecord,
    | 'id'
    | 'coffee'
    | 'method'
    | 'brewingDeviceId'
    | 'grindSetting'
    | 'dose'
    | 'water'
    | 'sealed'
    | 'isDialedIn'
  >,
  time: number | null,
): MethodBrewRow => ({
  id: brew.id,
  coffeeName: brew.coffee.name,
  roasterName: coffeeRoaster(brew.coffee) ?? null,
  methodName: brew.method?.name ?? '',
  brewingDeviceId: brew.brewingDeviceId,
  grindSetting: brew.grindSetting,
  dose: brew.dose,
  water: brew.water,
  time,
  sealed: brew.sealed,
  isDialedIn: brew.isDialedIn,
})

type SearchedBrew = SearchableBrew &
  Parameters<typeof toMethodBrewRow>[0] & {
    coffeeId: string
    isDialedIn: boolean
  }

function searchedPage<T extends SearchedBrew>(
  brews: Array<T>,
  filters: BrewFilters,
  time: (brew: T) => number | null,
  formatTime: (time: number) => string,
): MethodBrewPage {
  const search = searchOf(filters)
  const items = brews.filter(
    (brew) =>
      (!filters.coffeeId || brew.coffeeId === filters.coffeeId) &&
      (!filters.dialedInOnly || brew.isDialedIn) &&
      brewMatchesSearch(search, brew, time(brew), formatTime),
  )
  return {
    total: items.length,
    items: items.map((brew) => toMethodBrewRow(brew, time(brew))),
  }
}

async function methodBrewCatalog(
  client: Client,
  methodList: Promise<Array<{ id: string; name: string }>>,
  isMethodDevice: (device: { type: { name: string } }) => boolean,
): Promise<MethodBrewCatalog> {
  const [coffees, methods, grinders, devices] = await Promise.all([
    client.coffee.getAll.query(),
    methodList,
    client.grinder.list.query(),
    client.brewingDevice.list.query(),
  ])
  const named = (rows: Array<{ id: string; name: string }>) =>
    rows.map(({ id, name }) => ({ id, name }))
  return {
    coffees: coffees.map((coffee) => ({
      id: coffee.id,
      name: coffee.name,
      label: coffeeOptionLabel(coffee),
      detail: coffeeRoaster(coffee),
    })),
    methods: named(methods),
    grinders: grinders.map(gearOption),
    devices: devices.filter(isMethodDevice).map(gearOption),
  }
}

// shortcut: there is no per-Coffee latest endpoint, so this takes the whole
// history, as web's form does; add one if histories grow large.
function latestUnsealed(
  brews: Array<Omit<MethodBrewRecord, 'coffee' | 'method'>>,
  coffeeId: string,
): MethodBrewPrefill | null {
  const brew = brews.find((b) => b.coffeeId === coffeeId && !b.sealed)
  return brew
    ? {
        methodId: brew.methodId ?? null,
        grinderId: brew.grinderId,
        brewingDeviceId: brew.brewingDeviceId,
        roastDate: brew.roastDate,
      }
    : null
}

export function createLivePourOverApi(): MethodBrewApi {
  const client = createClient()
  return {
    async list(offset, signal, filters) {
      if (filters && searchOf(filters)) {
        return searchedPage(
          await client.pouroverBrew.getAll.query(undefined, { signal }),
          filters,
          (brew) => brew.brewTime,
          formatBrewSeconds,
        )
      }
      const page = await client.pouroverBrew.getRecent.query(
        { limit: METHOD_BREW_PAGE_SIZE, offset, ...pageFilters(filters) },
        { signal },
      )
      return {
        total: page.total,
        items: page.items.map((brew) => toMethodBrewRow(brew, brew.brewTime)),
      }
    },
    catalog: () =>
      methodBrewCatalog(
        client,
        client.pouroverMethod.list.query(),
        isPourOverDevice,
      ),
    latest: async (coffeeId) =>
      latestUnsealed(await client.pouroverBrew.getAll.query(), coffeeId),
    async addMethod(name) {
      const { id } = await client.pouroverMethod.create.mutate({ name })
      return { id, name }
    },
    async create({ time, brewEnvironment: _brewEnvironment, ...input }) {
      await client.pouroverBrew.create.mutate({
        ...input,
        brewTime: time,
        brewedOn: calendarDateFromLocalDate(new Date()),
      })
    },
  }
}

export function createLiveFrenchPressApi(): MethodBrewApi {
  const client = createClient()
  return {
    async list(offset, signal, filters) {
      if (filters && searchOf(filters)) {
        return searchedPage(
          await client.frenchpressBrew.getAll.query(undefined, { signal }),
          filters,
          (brew) => brew.steepTime,
          formatBrewSeconds,
        )
      }
      const page = await client.frenchpressBrew.getRecent.query(
        { limit: METHOD_BREW_PAGE_SIZE, offset, ...pageFilters(filters) },
        { signal },
      )
      return {
        total: page.total,
        items: page.items.map((brew) => toMethodBrewRow(brew, brew.steepTime)),
      }
    },
    catalog: () =>
      methodBrewCatalog(
        client,
        client.frenchpressMethod.list.query(),
        isFrenchPressDevice,
      ),
    latest: async (coffeeId) =>
      latestUnsealed(await client.frenchpressBrew.getAll.query(), coffeeId),
    async addMethod(name) {
      const { id } = await client.frenchpressMethod.create.mutate({ name })
      return { id, name }
    },
    async create({ time, brewEnvironment: _brewEnvironment, ...input }) {
      await client.frenchpressBrew.create.mutate({
        ...input,
        steepTime: time,
        brewedOn: calendarDateFromLocalDate(new Date()),
      })
    },
  }
}

export function createLiveAeroPressApi(): MethodBrewApi {
  const client = createClient()
  return {
    async list(offset, signal, filters) {
      if (filters && searchOf(filters)) {
        return searchedPage(
          await client.aeropressBrew.getAll.query(undefined, { signal }),
          filters,
          (brew) => brew.steepTime,
          formatBrewSeconds,
        )
      }
      const page = await client.aeropressBrew.getRecent.query(
        { limit: METHOD_BREW_PAGE_SIZE, offset, ...pageFilters(filters) },
        { signal },
      )
      return {
        total: page.total,
        items: page.items.map((brew) => toMethodBrewRow(brew, brew.steepTime)),
      }
    },
    catalog: () =>
      methodBrewCatalog(
        client,
        client.aeropressMethod.list.query(),
        isAeropressDevice,
      ),
    latest: async (coffeeId) =>
      latestUnsealed(await client.aeropressBrew.getAll.query(), coffeeId),
    async addMethod(name) {
      const { id } = await client.aeropressMethod.create.mutate({ name })
      return { id, name }
    },
    // AeroPress brews have no water temp column.
    async create({
      time,
      waterTemp: _waterTemp,
      brewEnvironment: _brewEnvironment,
      ...input
    }) {
      await client.aeropressBrew.create.mutate({
        ...input,
        steepTime: time,
        brewedOn: calendarDateFromLocalDate(new Date()),
      })
    },
  }
}

export function createLiveColdBrewApi(): MethodBrewApi {
  const client = createClient()
  return {
    async list(offset, signal, filters) {
      if (filters && searchOf(filters)) {
        return searchedPage(
          await client.coldBrewBrew.getAll.query(undefined, { signal }),
          filters,
          (brew) => brew.steepTime,
          formatSteepMinutes,
        )
      }
      const page = await client.coldBrewBrew.getRecent.query(
        { limit: METHOD_BREW_PAGE_SIZE, offset, ...pageFilters(filters) },
        { signal },
      )
      return {
        total: page.total,
        items: page.items.map((brew) => toMethodBrewRow(brew, brew.steepTime)),
      }
    },
    catalog: () =>
      methodBrewCatalog(client, Promise.resolve([]), isColdBrewDevice),
    latest: async (coffeeId) =>
      latestUnsealed(await client.coldBrewBrew.getAll.query(), coffeeId),
    addMethod: () => Promise.reject(new Error('Cold Brew has no methods')),
    // Cold Brew has no method or water temp columns, and its time is minutes.
    async create({
      time,
      methodId: _methodId,
      waterTemp: _waterTemp,
      brewEnvironment,
      ...input
    }) {
      // The form refuses this first; a caller that skips it gets the same words.
      if (!brewEnvironment) throw new Error(SELECT_BREW_ENVIRONMENT_ERROR)
      await client.coldBrewBrew.create.mutate({
        ...input,
        steepTime: time,
        brewEnvironment,
        brewedOn: calendarDateFromLocalDate(new Date()),
      })
    },
  }
}

type Client = ReturnType<typeof createClient>

// Every page of one Coffee's Shots, so its Brews list is complete.
async function allShotsOf(
  client: Client,
  coffeeId: string,
  signal?: AbortSignal,
) {
  const shots: Array<ShotRecord> = []
  let cursor: string | undefined
  do {
    const page = await client.espressoShot.getRecent.query(
      {
        limit: 50,
        coffeeId,
        ...(cursor ? { cursor } : {}),
      },
      { signal },
    )
    shots.push(...page.items)
    cursor = page.nextCursor ?? undefined
  } while (cursor)
  return shots
}

type BrewRecord = {
  id: string
  createdAt: Date
  sealed: boolean
  isDialedIn: boolean
  brewingDeviceId: string | null
  grindSetting: string | null
  dose: string | null
}

const toBrewRow = (
  brew: BrewRecord,
  method: BrewMethod,
  output: string | null,
  time: number | null,
): BrewRow => ({
  id: brew.id,
  method,
  createdAt: brew.createdAt,
  sealed: brew.sealed,
  isDialedIn: brew.isDialedIn,
  brewingDeviceId: brew.brewingDeviceId,
  grindSetting: brew.grindSetting,
  dose: brew.dose,
  output,
  time,
})

export function createLiveCoffeesApi(): CoffeesApi {
  const client = createClient()
  const named = (rows: Array<{ id: string; name: string }>) =>
    rows.map(({ id, name }) => ({ id, name }))
  return {
    list: () => client.coffee.getAll.query(),
    async lookups() {
      const [roaster, roastLevel, country, process] = await Promise.all([
        client.roaster.list.query(),
        client.roastLevel.list.query(),
        client.country.list.query(),
        client.coffeeProcess.getAll.query(),
      ])
      return {
        roaster: named(roaster),
        roastLevel: named(roastLevel),
        country: named(country),
        process: named(process),
      }
    },
    regions: async (countryId) =>
      named(await client.region.getAll.query(countryId)),
    async addLookup(kind, name) {
      const create = {
        roaster: client.roaster.create,
        roastLevel: client.roastLevel.create,
        country: client.country.create,
        process: client.coffeeProcess.create,
      }[kind]
      const { id } = await create.mutate({ name })
      return { id, name }
    },
    async addRegion(countryId, name) {
      const { id } = await client.region.create.mutate({ countryId, name })
      return { id, name }
    },
    async save({ id, ...coffee }) {
      if (id) await client.coffee.update.mutate({ id, ...coffee })
      else await client.coffee.create.mutate(coffee)
    },
    async listBrews(
      coffeeId: string,
      signal?: AbortSignal,
    ): Promise<Array<BrewRow>> {
      // shortcut: the other methods have no per-Coffee feed, so this reads
      // each method's whole (sealed) history and keeps this Coffee's; add a
      // coffeeId input to their getAll if histories grow large.
      const [shots, pourOver, aeropress, frenchPress, coldBrew] =
        await Promise.all([
          allShotsOf(client, coffeeId, signal),
          client.pouroverBrew.getAll.query(undefined, { signal }),
          client.aeropressBrew.getAll.query(undefined, { signal }),
          client.frenchpressBrew.getAll.query(undefined, { signal }),
          client.coldBrewBrew.getAll.query(undefined, { signal }),
        ])
      const ofThisCoffee = <T extends { coffeeId: string }>(brews: Array<T>) =>
        brews.filter((brew) => brew.coffeeId === coffeeId)
      return [
        ...shots.map((b) => toBrewRow(b, 'Espresso', b.yield, b.time)),
        ...ofThisCoffee(pourOver).map((b) =>
          toBrewRow(b, 'Pour Over', b.water, b.brewTime),
        ),
        ...ofThisCoffee(aeropress).map((b) =>
          toBrewRow(b, 'AeroPress', b.water, b.steepTime),
        ),
        ...ofThisCoffee(frenchPress).map((b) =>
          toBrewRow(b, 'French Press', b.water, b.steepTime),
        ),
        ...ofThisCoffee(coldBrew).map((b) =>
          toBrewRow(b, 'Cold Brew', b.water, b.steepTime),
        ),
      ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    },
  }
}

export function createLiveEquipmentApi(): EquipmentApi {
  const client = createClient()
  const gear = {
    grinder: client.grinder,
    device: client.brewingDevice,
  }
  return {
    async list() {
      const [grinders, devices] = await Promise.all([
        client.grinder.list.query(),
        client.brewingDevice.list.query(),
      ])
      return {
        grinders: grinders.map(({ id, name, brand }) => ({ id, name, brand })),
        devices: devices.map(({ id, name, brand, typeId, type }) => ({
          id,
          name,
          brand,
          typeId,
          typeName: type.name,
        })),
      }
    },
    plan: async () => (await client.plan.current.query()).plan,
    deviceTypes: async () =>
      (await client.brewingDeviceType.list.query()).map(({ id, name }) => ({
        id,
        name,
      })),
    async addDeviceType(name) {
      const { id } = await client.brewingDeviceType.create.mutate({ name })
      return { id, name }
    },
    async save(input) {
      if (input.kind === 'grinder') {
        const { kind: _kind, id, ...grinder } = input
        if (id) await client.grinder.update.mutate({ id, ...grinder })
        else await client.grinder.create.mutate(grinder)
        return
      }
      const { kind: _kind, id, ...device } = input
      if (id) await client.brewingDevice.update.mutate({ id, ...device })
      else await client.brewingDevice.create.mutate(device)
    },
    brewCount: (kind, id) => gear[kind].brewCount.query(id),
    async remove(kind, id) {
      await gear[kind].delete.mutate(id)
    },
  }
}

export function createLiveDialedInApi(): DialedInApi {
  const client = createClient()
  return {
    async reference(key, signal) {
      const views = await client.dialedInBrew.get.query(key, { signal })
      const view = views.at(0)
      return view
        ? {
            deviceName: view.deviceName,
            sealed: view.sealed,
            grindSetting: view.grindSetting,
            dose: view.dose,
            output: view.outputGrams,
            time: view.time,
          }
        : null
    },
    async set(mark) {
      await client.dialedInBrew.set.mutate(mark)
    },
    async unset(brewId) {
      await client.dialedInBrew.unset.mutate({ brewId })
    },
  }
}

export function createLiveBrewCoffeeIds(): BrewCoffeeIdsApi {
  const client = createClient()
  return (method) => {
    switch (method) {
      case 'espresso':
        return client.espressoShot.getCoffeeIds.query()
      case 'pourover':
        return client.pouroverBrew.getCoffeeIds.query()
      case 'frenchpress':
        return client.frenchpressBrew.getCoffeeIds.query()
      case 'aeropress':
        return client.aeropressBrew.getCoffeeIds.query()
      case 'coldbrew':
        return client.coldBrewBrew.getCoffeeIds.query()
      default: {
        const unknown: never = method
        return Promise.reject(new Error(`Unknown brew method ${unknown}`))
      }
    }
  }
}

type DetailRecord = {
  id: string
  coffee: Parameters<typeof coffeeOptionLabel>[0]
  createdAt: Date
  brewedOn: string
  sealed: boolean
  isDialedIn: boolean
  brewingDeviceId: string | null
  grinder: BrewGear | null
  brewingDevice: BrewGear | null
  roastDate: string | null
  grindSetting: string | null
  dose: string | null
  notes: string | null
}

function toBrewDetail(
  brew: DetailRecord,
  method: BrewMethod,
  recipe: Pick<
    BrewDetail,
    'variant' | 'output' | 'time' | 'waterTemp' | 'brewEnvironment'
  >,
): BrewDetail {
  return {
    id: brew.id,
    method,
    coffeeName: brew.coffee.name,
    roasterName: coffeeRoaster(brew.coffee) ?? null,
    createdAt: brew.createdAt,
    brewedOn: brew.brewedOn,
    sealed: brew.sealed,
    isDialedIn: brew.isDialedIn,
    brewingDeviceId: brew.brewingDeviceId,
    grinder: brew.grinder,
    brewingDevice: brew.brewingDevice,
    roastDate: brew.roastDate,
    grindSetting: brew.grindSetting,
    dose: brew.dose,
    notes: brew.notes,
    ...recipe,
  }
}

export function createLiveBrewDetailApi(): BrewDetailApi {
  const client = createClient()
  return {
    async get(method, id, signal) {
      switch (method) {
        case 'espresso': {
          const shot = await client.espressoShot.getById.query(id, { signal })
          return toBrewDetail(shot, 'Espresso', {
            variant: null,
            output: shot.yield,
            time: shot.time,
            waterTemp: null,
            brewEnvironment: null,
          })
        }
        case 'pourover': {
          const brew = await client.pouroverBrew.getById.query(id, { signal })
          return toBrewDetail(brew, 'Pour Over', {
            variant: brew.method?.name ?? null,
            output: brew.water,
            time: brew.brewTime,
            waterTemp: brew.waterTemp,
            brewEnvironment: null,
          })
        }
        case 'frenchpress': {
          const brew = await client.frenchpressBrew.getById.query(id, {
            signal,
          })
          return toBrewDetail(brew, 'French Press', {
            variant: brew.method?.name ?? null,
            output: brew.water,
            time: brew.steepTime,
            waterTemp: brew.waterTemp,
            brewEnvironment: null,
          })
        }
        case 'aeropress': {
          const brew = await client.aeropressBrew.getById.query(id, { signal })
          return toBrewDetail(brew, 'AeroPress', {
            variant: brew.method?.name ?? null,
            output: brew.water,
            time: brew.steepTime,
            waterTemp: null,
            brewEnvironment: null,
          })
        }
        case 'coldbrew': {
          const brew = await client.coldBrewBrew.getById.query(id, { signal })
          return toBrewDetail(brew, 'Cold Brew', {
            variant: null,
            output: brew.water,
            time: brew.steepTime,
            waterTemp: null,
            brewEnvironment: brew.brewEnvironment,
          })
        }
        default: {
          const unknown: never = method
          throw new Error(`Unknown brew method ${unknown}`)
        }
      }
    },
  }
}

export async function passwordSignUpOpen() {
  return createClient().account.passwordSignUpOpen.query()
}

export function createLiveAccountApi(): AccountApi {
  const client = createClient()
  return {
    async plan() {
      const { plan, subscription, grant, endedGrant } =
        await client.plan.current.query()
      return { plan, subscription, grant, endedGrant }
    },
    storeOffer,
    async buy(userId, packageId) {
      const result = await buyPackage(userId, packageId)
      if (result !== 'bought') return result
      try {
        await client.plan.syncStore.mutate()
        return result
      } catch {
        return 'pending'
      }
    },
    async restorePurchases(userId) {
      await restoreStorePurchases(userId)
      await client.plan.syncStore.mutate()
    },
    async manageInStore(store) {
      await Linking.openURL(storeSubscriptionsUrl[store])
    },
    async openWeb(page) {
      await Linking.openURL(`${apiBaseUrl()}${page}`)
    },
    async personDeleteConfigured() {
      const response = await fetchWithTimeout(
        `${apiBaseUrl()}/api/person-delete-configured`,
      )
      if (!response.ok) return false
      const body: unknown = await response.json()
      return (
        typeof body === 'object' &&
        body !== null &&
        'configured' in body &&
        body.configured === true
      )
    },
    async remove() {
      await client.account.delete.mutate()
    },
    async restore() {
      await client.account.restore.mutate()
    },
  }
}
