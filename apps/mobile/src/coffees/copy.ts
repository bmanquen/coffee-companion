export { SEALED_SHOT as SEALED_BREW } from '@coffee-companion/brew-display'

// Espresso and Pour Over, picked with the method select, as on web.
export const TAB_ESPRESSO = 'Brews'
export const TAB_COFFEES = 'Coffees'
export const TAB_ESPRESSO_TEST_ID = 'tab-espresso'
export const TAB_COFFEES_TEST_ID = 'tab-coffees'

export const COFFEES_HEADING = 'Coffees'
export const SEARCH_COFFEES = 'Search coffees...'
export const EMPTY_COFFEES = 'No coffees yet.'
export const NO_MATCHING_COFFEES = 'No coffees match your search.'
export const LOADING_COFFEES = 'Loading coffees'
export const ERROR_LOAD_COFFEES = "We couldn't load your coffees. Try again."

export const BACK_TO_COFFEES = 'Back'
export const LABEL_ROASTER = 'Roaster'
export const LABEL_ROAST_LEVEL = 'Roast level'
export const LABEL_ORIGINS = 'Origins'
export const LABEL_VARIETIES = 'Varieties'
export const LABEL_NOTES = 'Notes'
export const SHOW_MORE = 'Show more'
export const DIALED_IN = 'Dialed in'
export const BREWS_HEADING = 'Brews'
export const EMPTY_BREWS = 'No brews of this coffee yet.'
export const LOADING_BREWS = 'Loading brews'
export const ERROR_LOAD_BREWS =
  "We couldn't load this coffee's brews. Try again."

export const COFFEE_LIST_TEST_ID = 'coffee-list'
export const COFFEE_SEARCH_TEST_ID = 'coffee-search'
export const COFFEE_ROW_TEST_ID_PREFIX = 'coffee-row-'
export const COFFEE_DETAIL_TEST_ID = 'coffee-detail'
export const COFFEE_DETAIL_BACK_TEST_ID = 'coffee-detail-back'
export const COFFEE_NOTES_TEST_ID = 'coffee-notes'
export const COFFEE_NOTES_MEASURE_TEST_ID = 'coffee-notes-measure'
export const BREW_ROW_TEST_ID_PREFIX = 'brew-row-'
export const BREW_SUMMARY_TEST_ID = 'brew-summary'

export const ADD_COFFEE = 'Add Coffee'
export const EDIT_COFFEE = 'Edit Coffee'
export const SAVE_COFFEE = 'Save'
export const SAVING_COFFEE = 'Saving…'
export const LABEL_NAME = 'Name'
export const ADD_ORIGIN = 'Add origin'
export const REMOVE_ORIGIN = 'Remove origin'
export const ENTER_A_NAME = 'Enter a name'
export const SELECT_A_ROASTER = 'Select a roaster'
export const SELECT_A_ROAST_LEVEL = 'Select a roast level'
export const SELECT_PLACEHOLDER = 'Select'
export const SELECT_COUNTRY_FIRST = 'Select a country first'
export const ERROR_SAVE_COFFEE = "We couldn't save this coffee. Try again."
export const ERROR_LOAD_REGIONS = "We couldn't load this country's regions."
export const ERROR_LOAD_PICK_LISTS =
  "We couldn't load roasters, roast levels, and countries. Try again."

const ORIGIN_PARTS = {
  country: 'Country',
  region: 'Region',
  process: 'Process',
}
export function originLabel(n: number, part: keyof typeof ORIGIN_PARTS) {
  return `Origin ${n} ${ORIGIN_PARTS[part]}`
}

export const ADD_COFFEE_TEST_ID = 'add-coffee'
export const EDIT_COFFEE_TEST_ID = 'edit-coffee'
export const COFFEE_FORM_TEST_ID = 'coffee-form'
export const COFFEE_FORM_SAVE_TEST_ID = 'coffee-form-save'
export const COFFEE_FORM_ERROR_TEST_ID = 'coffee-form-error'
