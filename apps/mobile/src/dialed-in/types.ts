import type { BrewingMethod } from '@coffee-companion/api/lib/dialed-in-brew'
import type { BrewMethod, BrewRecipe } from '../coffees/types'

export const BREWING_METHOD: Record<BrewMethod, BrewingMethod> = {
  Espresso: 'espresso',
  'Pour Over': 'pourover',
  AeroPress: 'aeropress',
  'French Press': 'frenchpress',
  'Cold Brew': 'coldBrew',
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
  reference: (
    key: DialedInKey,
    signal?: AbortSignal,
  ) => Promise<DialedInReference | null>
  set: (mark: DialedInMark) => Promise<void>
  unset: (brewId: string) => Promise<void>
}

const offline = () => Promise.reject(new Error('Not connected'))

export const idleDialedInApi: DialedInApi = {
  reference: () => Promise.resolve(null),
  set: offline,
  unset: offline,
}
