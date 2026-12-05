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
export const ERROR_PREFILL_BREW =
  "We couldn't load this coffee's last brew. Enter it yourself."

// The copy, test IDs and query keys of one method on the shared Log Brew
// screens. Test IDs derive from the name, so Pour Over keeps `pour-over-*`.
function methodBrewKind<TId extends string>(
  id: TId,
  name: string,
  time: { label: string; summary: string },
  // AeroPress brews have no water temp column.
  waterTemp = true,
) {
  const lower = name.toLowerCase()
  const slug = lower.replace(/ /g, '-')
  return {
    id,
    name,
    logHeading: `Log ${name} Brew`,
    empty: `No ${lower} brews yet.`,
    loading: `Loading ${lower} brews`,
    refreshing: `Refreshing ${lower} brews`,
    errorLoad: `We couldn't load your ${lower} brews. Try again.`,
    labelMinutes: `${time.label} (min)`,
    labelSeconds: `${time.label} (s)`,
    timeSummary: time.summary,
    waterTemp,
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

export const POUR_OVER = methodBrewKind('pourover', 'Pour Over', {
  label: 'Brew Time',
  summary: 'Time',
})
// Web labels French Press time Steep Time and its summary column Steep.
export const FRENCH_PRESS = methodBrewKind('frenchpress', 'French Press', {
  label: 'Steep Time',
  summary: 'Steep',
})
export const AEROPRESS = methodBrewKind(
  'aeropress',
  'AeroPress',
  { label: 'Steep Time', summary: 'Steep' },
  false,
)
export const METHOD_BREW_KINDS = [POUR_OVER, FRENCH_PRESS, AEROPRESS]
export type MethodBrewKind = (typeof METHOD_BREW_KINDS)[number]

// The Brews tab's method select, as on web's Brews page.
export const LABEL_BREW_METHOD = 'Brew Method'
export const BREW_METHODS = [
  { id: 'espresso', name: 'Espresso' },
  ...METHOD_BREW_KINDS.map(({ id, name }) => ({ id, name })),
] as const
export type MobileBrewMethod = 'espresso' | MethodBrewKind['id']
