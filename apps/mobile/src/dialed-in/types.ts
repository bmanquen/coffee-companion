import type { BrewingMethod } from '@coffee-companion/api/lib/dialed-in-brew'
import type { BrewMethod, BrewRecipe, BrewRow } from '../coffees/types'

export const BREWING_METHOD = {
  Espresso: 'espresso',
  'Pour Over': 'pourover',
  AeroPress: 'aeropress',
  'French Press': 'frenchpress',
  'Cold Brew': 'coldBrew',
} as const satisfies Record<BrewMethod, BrewingMethod>

export type DialedInRow = BrewRow & {
  coffeeId: string
  coffeeName: string
  deviceName: string | null
}

export type DialedInKey = {
  coffeeId: string
  brewingMethod: BrewingMethod
  brewingDeviceId: string
}

export type DialedInMark = {
  brewingMethod: BrewingMethod
  brewingDeviceId: string
  brewId: string
}

export type DialedInReference = Omit<BrewRecipe, 'method'> & {
  deviceName: string
}

export type DialedInApi = {
  list: (signal?: AbortSignal) => Promise<Array<DialedInRow>>
  reference: (
    key: DialedInKey,
    signal?: AbortSignal,
  ) => Promise<DialedInReference | null>
  set: (mark: DialedInMark) => Promise<void>
  unset: (brewId: string) => Promise<void>
}

const offline = () => Promise.reject(new Error('Not connected'))

export const idleDialedInApi: DialedInApi = {
  list: () => Promise.resolve([]),
  reference: () => Promise.resolve(null),
  set: offline,
  unset: offline,
}
