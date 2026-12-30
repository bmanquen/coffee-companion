import { TRPCError } from '@trpc/server'
import { roastedByBrewDate } from './calendar-date'
import {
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
    | { createdAt: Date; roastDate: string | null; notes: string | null }
    | undefined,
) {
  if (!stored) return
  const roastDate = kept(input.roastDate, stored.roastDate)
  if (roastDate && !roastedByBrewDate(roastDate, stored.createdAt)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: ROAST_DATE_AFTER_BREW })
  }
  refuseLongNotes(input.notes, stored.notes)
}
