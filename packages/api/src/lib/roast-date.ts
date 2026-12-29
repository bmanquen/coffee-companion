import { TRPCError } from '@trpc/server'
import { roastedByBrewDate } from './calendar-date'
import { ROAST_DATE_AFTER_BREW } from './text-limits'

export function refuseRoastAfterBrew(
  roastDate: string | null | undefined,
  stored: { createdAt: Date; roastDate: string | null } | undefined,
) {
  if (!stored) return
  const effective = roastDate === undefined ? stored.roastDate : roastDate
  if (effective && !roastedByBrewDate(effective, stored.createdAt)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: ROAST_DATE_AFTER_BREW })
  }
}
