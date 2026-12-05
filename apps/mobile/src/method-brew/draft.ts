import { isCalendarDate } from '@coffee-companion/api/lib/calendar-date'
import {
  SEALED_SHOT,
  formatBrewRatio,
  formatBrewSeconds,
} from '@coffee-companion/brew-display'
import {
  ENTER_A_GRIND_SETTING,
  ENTER_A_NUMBER,
  MUST_BE_A_NUMBER,
  MUST_BE_A_WHOLE_NUMBER,
  NUMBER_TOO_LARGE,
  SELECT_COFFEE_ERROR,
  SELECT_DEVICE_ERROR,
  SELECT_GRINDER_ERROR,
  USE_CALENDAR_DATE,
} from '../espresso/copy'
import { SELECT_METHOD_ERROR } from './copy'
import type { MethodBrewKind } from './copy'
import type { MethodBrewCreate, MethodBrewRow } from './types'

export type MethodBrewDraft = {
  coffeeId: string
  methodId: string
  grinderId: string
  brewingDeviceId: string
  roastDate: string
  dose: string
  water: string
  // The time is entered as minutes and seconds, as on web.
  minutes: string
  seconds: string
  waterTemp: string
  grindSetting: string
  notes: string
}

export type MethodBrewErrors = Partial<
  Record<Exclude<keyof MethodBrewDraft, 'minutes' | 'seconds'> | 'time', string>
>

const DECIMAL = /^\d+(\.\d+)?$/
const WHOLE = /^\d+$/
const SIGNED_WHOLE = /^-?\d+$/
// The time and water_temp columns are 32-bit integer columns.
const INT_MAX = 2_147_483_647

export function emptyMethodBrewDraft(): MethodBrewDraft {
  return {
    coffeeId: '',
    methodId: '',
    grinderId: '',
    brewingDeviceId: '',
    roastDate: '',
    dose: '',
    water: '',
    minutes: '',
    seconds: '',
    waterTemp: '',
    grindSetting: '',
    notes: '',
  }
}

function decimalError(value: string) {
  if (value.length === 0) return ENTER_A_NUMBER
  return DECIMAL.test(value) ? undefined : MUST_BE_A_NUMBER
}

export function parseMethodBrewDraft(
  draft: MethodBrewDraft,
  kind: Pick<MethodBrewKind, 'waterTemp'>,
):
  | { ok: true; value: MethodBrewCreate }
  | { ok: false; errors: MethodBrewErrors } {
  const errors: MethodBrewErrors = {}
  if (!draft.coffeeId) errors.coffeeId = SELECT_COFFEE_ERROR
  if (!draft.methodId) errors.methodId = SELECT_METHOD_ERROR
  if (!draft.grinderId) errors.grinderId = SELECT_GRINDER_ERROR
  if (!draft.brewingDeviceId) errors.brewingDeviceId = SELECT_DEVICE_ERROR
  const dose = decimalError(draft.dose)
  if (dose) errors.dose = dose
  const water = decimalError(draft.water)
  if (water) errors.water = water

  const { minutes, seconds } = draft
  const time = Number(minutes || 0) * 60 + Number(seconds || 0)
  if (!minutes && !seconds) errors.time = ENTER_A_NUMBER
  else if ((minutes && !WHOLE.test(minutes)) || (seconds && !WHOLE.test(seconds)))
    errors.time = MUST_BE_A_WHOLE_NUMBER
  else if (time > INT_MAX) errors.time = NUMBER_TOO_LARGE

  if (kind.waterTemp) {
    if (!draft.waterTemp) errors.waterTemp = ENTER_A_NUMBER
    else if (!SIGNED_WHOLE.test(draft.waterTemp))
      errors.waterTemp = MUST_BE_A_WHOLE_NUMBER
    else if (Math.abs(Number(draft.waterTemp)) > INT_MAX)
      errors.waterTemp = NUMBER_TOO_LARGE
  }

  if (!draft.grindSetting) errors.grindSetting = ENTER_A_GRIND_SETTING
  if (draft.roastDate && !isCalendarDate(draft.roastDate))
    errors.roastDate = USE_CALENDAR_DATE

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    value: {
      coffeeId: draft.coffeeId,
      methodId: draft.methodId,
      grinderId: draft.grinderId,
      brewingDeviceId: draft.brewingDeviceId,
      roastDate: draft.roastDate || null,
      dose: draft.dose,
      water: draft.water,
      time,
      waterTemp: kind.waterTemp ? Number(draft.waterTemp) : null,
      grindSetting: draft.grindSetting,
      notes: draft.notes || null,
    },
  }
}

// ADR-0002: the summary is the dial-in levers only, so water temp is left out.
export function methodBrewSummary(
  brew: MethodBrewRow,
  kind: MethodBrewKind,
): string {
  if (brew.sealed) return SEALED_SHOT
  const parts = [brew.methodName]
  if (brew.grindSetting) parts.push(`Grind ${brew.grindSetting}`)
  if (brew.dose) parts.push(`Dose ${brew.dose}g`)
  if (brew.water) parts.push(`Water ${brew.water}g`)
  const ratio = formatBrewRatio(brew.dose, brew.water)
  if (ratio) parts.push(`Ratio ${ratio}`)
  if (brew.time != null)
    parts.push(`${kind.timeSummary} ${formatBrewSeconds(brew.time)}`)
  return parts.join(' · ')
}
