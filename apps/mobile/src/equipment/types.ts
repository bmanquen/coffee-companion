import type { PlanId } from '@coffee-companion/api/lib/plan'
import type { Lookup } from '../coffees/types'

export type GearKind = 'grinder' | 'device'

export type Grinder = { id: string; name: string; brand: string }
export type BrewingDevice = Grinder & { typeId: string; typeName: string }

export type Equipment = {
  grinders: Array<Grinder>
  devices: Array<BrewingDevice>
}

export type GearSave =
  | { kind: 'grinder'; id?: string; name: string; brand: string }
  | {
      kind: 'device'
      id?: string
      name: string
      brand: string
      typeId: string
    }

export type EquipmentApi = {
  list: () => Promise<Equipment>
  plan: () => Promise<PlanId>
  deviceTypes: () => Promise<Array<Lookup>>
  addDeviceType: (name: string) => Promise<Lookup>
  save: (gear: GearSave) => Promise<void>
  brewCount: (kind: GearKind, id: string) => Promise<number>
  remove: (kind: GearKind, id: string) => Promise<void>
}

const offline = () => Promise.reject(new Error('Not connected'))

export const idleEquipmentApi: EquipmentApi = {
  list: () => Promise.resolve({ grinders: [], devices: [] }),
  plan: () => Promise.resolve('free'),
  deviceTypes: () => Promise.resolve([]),
  addDeviceType: offline,
  save: offline,
  brewCount: offline,
  remove: offline,
}

export function isGearKind(value: unknown): value is GearKind {
  return value === 'grinder' || value === 'device'
}
