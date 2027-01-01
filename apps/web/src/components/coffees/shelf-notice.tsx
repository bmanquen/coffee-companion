import { Link } from '@tanstack/react-router'
import { Lock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type ShelfState = {
  size: number
  coffeeIds: Array<string>
  total: number
}

// One slot per Shelf place, so "5 of 5" reads as full before it is read at all.
// The Pro cue waits until the Shelf is full: below that, nothing is Sealed yet.
export function ShelfCount({ shelf }: { shelf: ShelfState }) {
  const used = shelf.coffeeIds.length
  return (
    <div
      role="group"
      aria-label="Your Shelf"
      className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div aria-hidden className="flex gap-1">
          {Array.from({ length: shelf.size }, (_, slot) => (
            <span
              key={slot}
              className={cn(
                'h-1.5 w-5 rounded-full',
                slot < used ? 'bg-primary' : 'bg-muted',
              )}
            />
          ))}
        </div>
        <span className="grow basis-[min-content] text-muted-foreground">
          {used} of {shelf.size} on your Shelf
        </span>
      </div>
      {used >= shelf.size && (
        <Link
          to="/pricing"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          See Pro
        </Link>
      )}
    </div>
  )
}

// Marks the row itself, so which Coffees are off the Shelf is visible without
// opening each one. Muted rather than alarming: the Coffee is fully usable.
export function OffShelfBadge() {
  return (
    <Badge
      variant="outline"
      className="max-w-full font-normal whitespace-normal text-muted-foreground"
    >
      Off your Shelf
    </Badge>
  )
}

// An off-Shelf Coffee is still fully usable, so logging stays the main action.
export function OffShelfBanner() {
  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-background p-3 text-sm whitespace-normal sm:@min-[26rem]:flex-row sm:@min-[26rem]:items-center sm:@min-[26rem]:justify-between">
      <p className="flex min-w-0 items-start gap-2 text-left">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        This Coffee is off your Shelf. New brews stay readable — earlier ones
        are Sealed until you upgrade.
      </p>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button
          asChild
          size="sm"
          className="@max-3xs:h-auto @max-3xs:shrink @max-3xs:py-1.5 @max-3xs:text-center @max-3xs:whitespace-normal"
        >
          <Link to="/brews">Log a brew</Link>
        </Button>
        <Button
          asChild
          size="sm"
          variant="outline"
          className="@max-3xs:h-auto @max-3xs:shrink @max-3xs:py-1.5 @max-3xs:text-center @max-3xs:whitespace-normal"
        >
          <Link to="/pricing">See Pro</Link>
        </Button>
      </div>
    </div>
  )
}

export const SEAL_TOAST_TITLE = 'A Coffee moved off your Shelf'

export const sealToastCopy = (size: number) =>
  `Your Shelf keeps your ${size} most-recently-brewed Coffees. Older history Seals; you can still brew and log.`
