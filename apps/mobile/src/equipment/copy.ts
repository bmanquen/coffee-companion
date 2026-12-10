import type { GearResource } from '@coffee-companion/api/lib/plan'
import type { GearKind } from './types'

export const EQUIPMENT_TITLE = 'Equipment'
export const EQUIPMENT_LIST_TEST_ID = 'equipment-list'
export const EQUIPMENT_FORM_TEST_ID = 'equipment-form'
export const EQUIPMENT_SAVE_TEST_ID = 'equipment-form-save'
export const EQUIPMENT_DELETE_TEST_ID = 'equipment-form-delete'
export const EQUIPMENT_CONFIRM_DELETE_TEST_ID = 'equipment-confirm-delete'
export const EQUIPMENT_FORM_ERROR_TEST_ID = 'equipment-form-error'
export const GEAR_ROW_TEST_ID_PREFIX = 'gear-row-'

export const LOADING_EQUIPMENT = 'Loading equipment'
export const ERROR_LOAD_EQUIPMENT =
  "We couldn't load your equipment. Try again."
export const ERROR_LOAD_DEVICE_TYPES =
  "We couldn't load brewing device types. Try again."
export const ERROR_LOAD_PLAN = "We couldn't load your Plan. Try again."
export const ERROR_SAVE_GEAR = "We couldn't save this. Try again."
export const ERROR_DELETE_GEAR = "We couldn't delete this. Try again."

export const BACK = 'Back'
export const SAVE = 'Save'
export const SAVING = 'Saving…'
export const ADD = 'Add'
export const DELETE = 'Delete'
export const DELETING = 'Deleting…'
export const CANCEL = 'Cancel'
export const LABEL_NAME = 'Name'
export const LABEL_BRAND = 'Brand'
export const LABEL_TYPE = 'Type'
export const SELECT_PLACEHOLDER = 'Select'
export const ENTER_A_NAME = 'Enter a name'
export const ENTER_A_BRAND = 'Enter a brand'
export const SELECT_A_TYPE = 'Select a type'

type GearCopy = {
  resource: GearResource
  heading: string
  noun: string
  add: string
  edit: string
  empty: string
  addTestId: string
  tabTestId: string
}

export const GEAR: Record<GearKind, GearCopy> = {
  grinder: {
    resource: 'grinders',
    heading: 'Grinders',
    noun: 'grinder',
    add: 'Add Grinder',
    edit: 'Edit Grinder',
    empty: 'No grinders yet.',
    addTestId: 'add-grinder',
    tabTestId: 'equipment-tab-grinder',
  },
  device: {
    resource: 'brewingDevices',
    heading: 'Brewing Devices',
    noun: 'brewing device',
    add: 'Add Brewing Device',
    edit: 'Edit Brewing Device',
    empty: 'No brewing devices yet.',
    addTestId: 'add-brewing-device',
    tabTestId: 'equipment-tab-device',
  },
}

const brews = (count: number) => `${count} ${count === 1 ? 'brew' : 'brews'}`

const DIALED_IN = ', including any you marked as dialed in'

export function deleteWarning(name: string, count: number | undefined) {
  const consequence =
    count === undefined
      ? `This also permanently deletes every brew made with it${DIALED_IN}.`
      : count === 0
        ? 'No brews were made with it.'
        : `This also permanently deletes ${brews(count)} made with it${DIALED_IN}.`
  return `Are you sure you want to delete "${name}"? ${consequence} This cannot be undone.`
}

export function deleteLabel(noun: string, count: number | undefined) {
  return count ? `Delete ${noun} and ${brews(count)}` : DELETE
}
