import { isEspressoDevice } from '@coffee-companion/api/lib/espresso'
import type { NamedOption } from './types'

type Gear = { id: string; name: string; brand: string }

export function gearOption({ id, name, brand }: Gear): NamedOption {
  const detail = brand.trim()
  return detail &&
    !` ${name.toLowerCase()} `.includes(` ${detail.toLowerCase()} `)
    ? { id, name, label: `${name} · ${detail}`, detail }
    : { id, name }
}

export function espressoDevicesFrom(
  devices: Array<Gear & { type: { name: string } }>,
): Array<NamedOption> {
  return devices.filter(isEspressoDevice).map(gearOption)
}
