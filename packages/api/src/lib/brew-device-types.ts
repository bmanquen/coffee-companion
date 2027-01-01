import { AEROPRESS_DEVICE_TYPE } from './aeropress'
import { COLD_BREW_DEVICE_TYPE } from './cold-brew'
import { ESPRESSO_DEVICE_TYPE } from './espresso'
import { FRENCH_PRESS_DEVICE_TYPE } from './frenchpress'
import { POUR_OVER_DEVICE_TYPE } from './pourover'

export const BREW_DEVICE_TYPE = {
  espresso: ESPRESSO_DEVICE_TYPE,
  pourover: POUR_OVER_DEVICE_TYPE,
  frenchpress: FRENCH_PRESS_DEVICE_TYPE,
  aeropress: AEROPRESS_DEVICE_TYPE,
  coldbrew: COLD_BREW_DEVICE_TYPE,
}
