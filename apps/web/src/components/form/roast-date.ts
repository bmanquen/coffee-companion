import { calendarDateFromLocalDate } from '@coffee-companion/api/lib/calendar-date'
import { ROAST_DATE_AFTER_BREW } from '@coffee-companion/api/lib/text-limits'

export function roastDateNotAfter(latest?: Date) {
  const check = ({ value }: { value: string | null | undefined }) =>
    value && value > calendarDateFromLocalDate(latest ?? new Date())
      ? ROAST_DATE_AFTER_BREW
      : undefined
  return { onChange: check }
}
