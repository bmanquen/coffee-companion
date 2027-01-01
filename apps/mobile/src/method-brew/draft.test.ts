import { calendarDateFromLocalDate } from '@coffee-companion/api/lib/calendar-date'
import { ROAST_DATE_AFTER_BREW } from '@coffee-companion/api/lib/text-limits'
import { USE_CALENDAR_DATE } from '../espresso/copy'
import { POUR_OVER } from './copy'
import { emptyMethodBrewDraft, parseMethodBrewDraft } from './draft'

function roastDateError(roastDate: string) {
  const parsed = parseMethodBrewDraft(
    { ...emptyMethodBrewDraft(), roastDate },
    POUR_OVER,
  )
  return parsed.ok ? undefined : parsed.errors.roastDate
}

describe('parseMethodBrewDraft roast date', () => {
  it('accepts today', () => {
    expect(
      roastDateError(calendarDateFromLocalDate(new Date())),
    ).toBeUndefined()
  })

  it('refuses tomorrow', () => {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    expect(roastDateError(calendarDateFromLocalDate(tomorrow))).toBe(
      ROAST_DATE_AFTER_BREW,
    )
  })

  it('refuses text that is not a calendar day', () => {
    expect(roastDateError('2026-02-30')).toBe(USE_CALENDAR_DATE)
  })
})
