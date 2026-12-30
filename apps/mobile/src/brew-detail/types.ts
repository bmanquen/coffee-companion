import type { BrewMethod } from '../coffees/types'
import type { MobileBrewMethod } from '../method-brew/copy'

export type BrewGear = { name: string; brand: string }

export type BrewDetail = {
  id: string
  method: BrewMethod
  coffeeName: string
  roasterName: string | null
  createdAt: Date
  brewedOn: string
  sealed: boolean
  isDialedIn: boolean
  brewingDeviceId: string | null
  variant: string | null
  grinder: BrewGear | null
  brewingDevice: BrewGear | null
  roastDate: string | null
  grindSetting: string | null
  dose: string | null
  output: string | null
  time: number | null
  waterTemp: number | null
  brewEnvironment: string | null
  notes: string | null
}

export type BrewDetailApi = {
  get: (
    method: MobileBrewMethod,
    id: string,
    signal?: AbortSignal,
  ) => Promise<BrewDetail>
}

export const idleBrewDetailApi: BrewDetailApi = {
  get: () => Promise.reject(new Error('Brew API is not configured')),
}
