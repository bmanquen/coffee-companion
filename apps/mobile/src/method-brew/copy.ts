import {
  formatBrewSeconds,
  formatSteepMinutes,
} from '@coffee-companion/brew-display'
import type { BrewMethod } from '../coffees/types'

export const LOG_BREW = 'Log Brew'
export const ERROR_LOAD_BREW_FORM =
  "We couldn't load your coffees and gear. Try again."

export const SAVE_MAY_HAVE_GONE_THROUGH =
  "We couldn't confirm this brew was saved. Go back and check your brews before logging it again."

export const LABEL_METHOD = 'Method'
export const SELECT_METHOD = 'Select Method'
export const SELECT_METHOD_ERROR = 'Select a method'
export const LABEL_WATER = 'Water (g)'
export const LABEL_WATER_TEMP = 'Water Temp (°C)'
export const LABEL_BREW_ENVIRONMENT = 'Brew Environment'
export const SELECT_BREW_ENVIRONMENT = 'Select Brew Environment'
// The server's own message for a missing environment.
export const SELECT_BREW_ENVIRONMENT_ERROR = 'Select Counter or Fridge'
export const BREW_ENVIRONMENTS = [
  { id: 'Counter', name: 'Counter' },
  { id: 'Fridge', name: 'Fridge' },
] as const
export type BrewEnvironment = (typeof BREW_ENVIRONMENTS)[number]['id']
export const ERROR_PREFILL_BREW =
  "We couldn't load this coffee's last brew. Enter it yourself."

// The copy, test IDs and query keys of one method on the shared Log Brew
// screens. Test IDs derive from the name, so Pour Over keeps `pour-over-*`.
function methodBrewKind<TId extends string>(
  id: TId,
  name: BrewMethod,
  {
    brew = `${name} Brew`,
    time,
    method = true,
    waterTemp = true,
    environment = false,
  }: {
    // One brew of this method, as web says it: Cold Brew's is a "Cold Brew".
    brew?: string
    // The time is entered in two boxes, major and minor units, as on web.
    time: {
      label: string
      major: string
      minor: string
      summary: string
      format: (total: number | null) => string
    }
    // Cold Brew has no method lookup (ADR-0001).
    method?: boolean
    // AeroPress and Cold Brew brews have no water temp column.
    waterTemp?: boolean
    // Cold Brew's Counter or Fridge, which stands in for water temp.
    environment?: boolean
  },
) {
  const brews = `${brew.toLowerCase()}s`
  const slug = name.toLowerCase().replace(/ /g, '-')
  return {
    id,
    name,
    logHeading: `Log ${brew}`,
    empty: `No ${brews} yet.`,
    loading: `Loading ${brews}`,
    refreshing: `Refreshing ${brews}`,
    errorLoad: `We couldn't load your ${brews}. Try again.`,
    labelTimeMajor: `${time.label} (${time.major})`,
    labelTimeMinor: `${time.label} (${time.minor})`,
    timeLabel: time.label,
    timeSummary: time.summary,
    formatTime: time.format,
    method,
    waterTemp,
    environment,
    listTestId: `${slug}-list`,
    rowTestIdPrefix: `${slug}-row-`,
    formTestId: `${slug}-form`,
    formErrorTestId: `${slug}-form-error`,
    logTestId: `${slug}-form-log`,
    logBrewTestId: `log-${slug}`,
    queryKey: `${slug}-brews`,
    catalogKey: `${slug}-catalog`,
  }
}

// Pour Over, French Press and AeroPress store seconds.
const inSeconds = (label: string, summary: string) => ({
  label,
  major: 'min',
  minor: 's',
  summary,
  format: formatBrewSeconds,
})

export const POUR_OVER = methodBrewKind('pourover', 'Pour Over', {
  time: inSeconds('Brew Time', 'Time'),
})
// Web labels French Press time Steep Time and its summary column Steep.
export const FRENCH_PRESS = methodBrewKind('frenchpress', 'French Press', {
  time: inSeconds('Steep Time', 'Steep'),
})
export const AEROPRESS = methodBrewKind('aeropress', 'AeroPress', {
  time: inSeconds('Steep Time', 'Steep'),
  waterTemp: false,
})
// Cold Brew steeps for hours, so its time is whole minutes, entered as hours
// and minutes as on web.
export const COLD_BREW = methodBrewKind('coldbrew', 'Cold Brew', {
  brew: 'Cold Brew',
  time: {
    label: 'Steep Time',
    major: 'h',
    minor: 'min',
    summary: 'Steep',
    format: formatSteepMinutes,
  },
  method: false,
  waterTemp: false,
  environment: true,
})
export const METHOD_BREW_KINDS = [POUR_OVER, FRENCH_PRESS, AEROPRESS, COLD_BREW]
export type MethodBrewKind = (typeof METHOD_BREW_KINDS)[number]

// The Brews tab's method select, as on web's Brews page.
export const LABEL_BREW_METHOD = 'Brew Method'
export const BREW_METHODS = [
  { id: 'espresso', name: 'Espresso' },
  ...METHOD_BREW_KINDS.map(({ id, name }) => ({ id, name })),
] as const
export type MobileBrewMethod = 'espresso' | MethodBrewKind['id']
