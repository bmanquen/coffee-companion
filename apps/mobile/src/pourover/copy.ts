export const POUR_OVER_HEADING = 'Pour Over'
export const LOG_BREW = 'Log Brew'
export const LOG_BREW_TEST_ID = 'log-pour-over'
export const LOG_POUR_OVER_HEADING = 'Log Pour Over Brew'
export const EMPTY_POUR_OVER = 'No pour over brews yet.'
export const LOADING_POUR_OVER = 'Loading pour over brews'
export const REFRESHING_POUR_OVER = 'Refreshing pour over brews'
export const ERROR_LOAD_POUR_OVER = "We couldn't load your pour over brews. Try again."
export const ERROR_LOAD_POUR_OVER_FORM =
  "We couldn't load your coffees and gear. Try again."

export const SAVE_MAY_HAVE_GONE_THROUGH =
  "We couldn't confirm this brew was saved. Go back and check your brews before logging it again."

export const LABEL_METHOD = 'Method'
export const SELECT_METHOD = 'Select Method'
export const SELECT_METHOD_ERROR = 'Select a method'
export const LABEL_WATER = 'Water (g)'
export const LABEL_BREW_MINUTES = 'Brew Time (min)'
export const LABEL_BREW_SECONDS = 'Brew Time (s)'
export const LABEL_WATER_TEMP = 'Water Temp (°C)'

export const POUR_OVER_LIST_TEST_ID = 'pour-over-list'
export const POUR_OVER_ROW_TEST_ID_PREFIX = 'pour-over-row-'
export const POUR_OVER_FORM_TEST_ID = 'pour-over-form'
export const POUR_OVER_FORM_ERROR_TEST_ID = 'pour-over-form-error'
export const POUR_OVER_LOG_TEST_ID = 'pour-over-form-log'
export const ERROR_PREFILL_POUR_OVER =
  "We couldn't load this coffee's last brew. Enter it yourself."

// The Brews tab's method select, as on web's Brews page.
export const LABEL_BREW_METHOD = 'Brew Method'
export const BREW_METHODS = [
  { id: 'espresso', name: 'Espresso' },
  { id: 'pourover', name: 'Pour Over' },
] as const
export type MobileBrewMethod = (typeof BREW_METHODS)[number]['id']
