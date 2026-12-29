import { TRPCError } from '@trpc/server'
import { roastedByBrewDate } from './calendar-date'
import { ROAST_DATE_AFTER_BREW } from './text-limits'

export function refuseRoastAfterBrew(
  roastDate: string | null | undefined,
  brewedAt: Date | undefined,
) {
  if (roastDate && brewedAt && !roastedByBrewDate(roastDate, brewedAt)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: ROAST_DATE_AFTER_BREW })
  }
}
