import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'

export type ShelfState = {
  size: number
  coffeeIds: Array<string>
  total: number
}

// The Pro cue waits until the Shelf is full: below that, nothing is Sealed yet.
export function ShelfCount({ shelf }: { shelf: ShelfState }) {
  const used = shelf.coffeeIds.length
  return (
    <p className="flex w-full items-center justify-between gap-3 text-sm text-muted-foreground">
      <span>
        {used} of {shelf.size} on your Shelf
      </span>
      {used >= shelf.size && (
        <Link
          to="/pricing"
          className="font-medium underline underline-offset-4"
        >
          See Pro
        </Link>
      )}
    </p>
  )
}

// An off-Shelf Coffee is still fully usable, so logging stays the main action.
export function OffShelfBanner() {
  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-muted/50 p-3 text-sm">
      <p>
        This Coffee is off your Shelf. New brews stay readable — earlier ones
        are Sealed until you upgrade.
      </p>
      <div className="flex gap-2">
        <Button asChild size="sm">
          <Link to="/brews">Log a brew</Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link to="/pricing">See Pro</Link>
        </Button>
      </div>
    </div>
  )
}

export const sealToastCopy = (size: number) =>
  `Your Shelf keeps your ${size} most-recently-brewed Coffees. Older history Seals; you can still brew and log.`
