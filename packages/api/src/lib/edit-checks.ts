import { TRPCError } from '@trpc/server'
import { brewDayWindow, utcCalendarDate } from './calendar-date'
import {
  BREW_DAY_OUT_OF_RANGE,
  NOTES_MAX_LENGTH,
  NOTES_TOO_LONG,
  ROAST_DATE_AFTER_BREW,
} from './text-limits'

function kept<T>(sent: T | undefined, stored: T): T {
  return sent === undefined ? stored : sent
}

export function refuseLongNotes(
  sent: string | null | undefined,
  stored: string | null,
) {
  const notes = kept(sent, stored)
  if (notes && notes.length > NOTES_MAX_LENGTH) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: NOTES_TOO_LONG })
  }
}

export function refuseInvalidEdit(
  input: { roastDate?: string | null; notes?: string | null },
  stored:
    | { brewedOn: string; roastDate: string | null; notes: string | null }
    | undefined,
) {
  if (!stored) return
  const roastDate = kept(input.roastDate, stored.roastDate)
  refuseRoastAfter(roastDate, stored.brewedOn)
  refuseLongNotes(input.notes, stored.notes)
}

function refuseRoastAfter(
  roastDate: string | null | undefined,
  brewedOn: string,
) {
  if (roastDate && roastDate > brewedOn) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: ROAST_DATE_AFTER_BREW })
  }
}

export function brewDayFor(
  input: { brewedOn?: string; roastDate?: string | null },
  now: Date,
): string {
  const { earliest, latest } = brewDayWindow(now)
  if (input.brewedOn === undefined) {
    refuseRoastAfter(input.roastDate, latest)
    const today = utcCalendarDate(now.getTime())
    return input.roastDate && input.roastDate > today ? input.roastDate : today
  }
  if (input.brewedOn < earliest || input.brewedOn > latest) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: BREW_DAY_OUT_OF_RANGE })
  }
  refuseRoastAfter(input.roastDate, input.brewedOn)
  return input.brewedOn
}
