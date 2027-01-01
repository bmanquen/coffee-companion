import { isEspressoDevice } from '@coffee-companion/api/lib/espresso'
import type { NamedOption } from './types'

type Gear = { id: string; name: string; brand: string }

function words(text: string) {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(' ')
}

export function gearOption({ id, name, brand }: Gear): NamedOption {
  const detail = brand.trim()
  return detail && !` ${words(name)} `.includes(` ${words(detail)} `)
    ? { id, name, label: `${name} · ${detail}`, detail }
    : { id, name }
}

export function espressoDevicesFrom(
  devices: Array<Gear & { type: { name: string } }>,
): Array<NamedOption> {
  return devices.filter(isEspressoDevice).map(gearOption)
}
