import { z } from 'zod'

// A calendar day with no time or timezone. Stored and transported as
// YYYY-MM-DD. `new Date('YYYY-MM-DD')` is UTC midnight (rolls back behind UTC);
// `toISOString()` / UTC getters on local midnight roll back ahead of UTC.
// Postgres has no year 0, so it would reject the insert instead of validation.
export const calendarDateSchema = z.iso
  .date()
  .refine((value) => !value.startsWith('0000-'), 'Enter a valid date')
export type CalendarDate = z.infer<typeof calendarDateSchema>

export function isCalendarDate(value: string): boolean {
  return calendarDateSchema.safeParse(value).success
}

function parts(value: string): [number, number, number] {
  const [year, month, day] = value.split('-').map(Number)
  return [year, month, day]
}

export function localDateFromCalendarDate(value: string): Date {
  const [year, month, day] = parts(value)
  return new Date(year, month - 1, day)
}

export function calendarDateFromLocalDate(value: Date): string {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function calendarDaysUntil(from: string, at: Date): number {
  const [year, month, day] = parts(from)
  // Civil Y-M-D through UTC so a 23- or 25-hour local day still counts as one.
  return (
    (Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) -
      Date.UTC(year, month - 1, day)) /
    86_400_000
  )
}

// Whole local calendar days between when the beans were roasted and when a brew
// was pulled — a fixed fact per brew (roast date → brew time), not "days since
// roast until now". Null when the brew has no roast date. This freshness
// number, not the raw date, is what matters for dialing in. Pure so it can be
// unit tested.
export function daysOffRoast(
  roastDate: string | null,
  brewedAt: Date,
): number | null {
  if (!roastDate) return null
  const days = calendarDaysUntil(roastDate, brewedAt)
  return days < 0 ? 0 : days
}
