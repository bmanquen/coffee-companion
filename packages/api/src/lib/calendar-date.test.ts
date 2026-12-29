import { describe, expect, it } from 'vitest'
import {
  calendarDateFromLocalDate,
  calendarDateSchema,
  calendarDaysUntil,
  isCalendarDate,
  localDateFromCalendarDate,
  roastedByBrewDate,
} from './calendar-date'

function zone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

describe('calendarDateSchema', () => {
  it('accepts a YYYY-MM-DD string', () => {
    expect(calendarDateSchema.parse('2026-05-01')).toBe('2026-05-01')
  })

  it('rejects a Date or a timestamp string', () => {
    expect(
      calendarDateSchema.safeParse(new Date('2026-05-01T00:00:00.000Z'))
        .success,
    ).toBe(false)
    expect(
      calendarDateSchema.safeParse('2026-05-01T00:00:00.000Z').success,
    ).toBe(false)
  })

  it('rejects a day that does not exist on the calendar', () => {
    expect(isCalendarDate('2026-02-30')).toBe(false)
    expect(isCalendarDate('2026-02-29')).toBe(false)
    expect(isCalendarDate('2026-04-31')).toBe(false)
    expect(isCalendarDate('2026-13-45')).toBe(false)
    expect(isCalendarDate('2024-02-29')).toBe(true)
    expect(isCalendarDate('2026-05-01')).toBe(true)
  })
})

describe('local calendar conversion', () => {
  it('is running in a zone where UTC conversion would shift the day', () => {
    const tz = zone()
    expect(['America/Chicago', 'Asia/Tokyo']).toContain(tz)
    if (tz === 'America/Chicago') {
      expect(new Date('2026-05-01').getDate()).toBe(30)
    }
    if (tz === 'Asia/Tokyo') {
      expect(new Date(2026, 4, 1).toISOString().slice(0, 10)).toBe('2026-04-30')
    }
  })

  it('round-trips a calendar day without shifting it', () => {
    expect(
      calendarDateFromLocalDate(localDateFromCalendarDate('2026-05-01')),
    ).toBe('2026-05-01')
    expect(calendarDateFromLocalDate(new Date(2026, 4, 1))).toBe('2026-05-01')
    const local = localDateFromCalendarDate('2026-05-01')
    expect(local.getFullYear()).toBe(2026)
    expect(local.getMonth()).toBe(4)
    expect(local.getDate()).toBe(1)
  })

  it('counts whole local calendar days', () => {
    expect(
      calendarDaysUntil('2026-06-10', new Date(2026, 5, 10, 23, 0, 0)),
    ).toBe(0)
    expect(
      calendarDaysUntil('2026-06-01', new Date('2026-06-13T08:00:00Z')),
    ).toBe(12)
  })

  it('counts calendar days across a spring-forward', () => {
    expect(calendarDaysUntil('2026-03-07', new Date(2026, 2, 9))).toBe(2)
  })

  it('counts calendar days across a fall-back', () => {
    expect(calendarDaysUntil('2026-10-31', new Date(2026, 10, 2))).toBe(2)
  })
})

describe('roastedByBrewDate', () => {
  it('allows a roast date up to the brew date in the earliest time zone', () => {
    const lastHourOfTheDayAtUtcPlus14 = new Date('2026-12-29T09:59:59Z')
    expect(roastedByBrewDate('2026-12-29', lastHourOfTheDayAtUtcPlus14)).toBe(
      true,
    )
    expect(roastedByBrewDate('2026-12-30', lastHourOfTheDayAtUtcPlus14)).toBe(
      false,
    )

    const nextDayAtUtcPlus14 = new Date('2026-12-29T10:00:00Z')
    expect(roastedByBrewDate('2026-12-30', nextDayAtUtcPlus14)).toBe(true)
    expect(roastedByBrewDate('2026-12-31', nextDayAtUtcPlus14)).toBe(false)
  })

  it('allows any earlier roast date', () => {
    expect(
      roastedByBrewDate('2025-01-31', new Date('2026-12-29T09:00:00Z')),
    ).toBe(true)
  })
})
