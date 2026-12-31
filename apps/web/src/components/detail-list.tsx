import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

export type DetailRow = { label: string; value: ReactNode; fullWidth?: boolean }

// The label/value detail grid shared by the entity detail components
// (BrewDetails, CoffeeDetails), rendered inside a card's expander or a desktop
// table sub-row (see ADR-0003). Labels align in a fixed-width column so values
// line up: one field per row on the mobile card, two per row on the wider
// desktop-table sub-row (lg). On the mobile card, fullWidth rows and filled
// Notes put the label above the value, and a short value drops under its label
// only when it can't fit beside it. Notes always spans the full width, with a
// dimmed placeholder when empty. Each entity owns its own field mapping; this
// owns only the presentation shell.
export function DetailList({
  rows,
  notes,
}: {
  // A value is usually text, but may be a node — a Sealed field stands in for
  // its value with the notice that explains why it is missing.
  rows: Array<DetailRow>
  notes: string | null
}) {
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-1.5 text-sm text-left lg:grid-cols-2">
      {rows
        .filter((row) => row.value != null && row.value !== '')
        .map((row) => (
          <div
            key={row.label}
            className={cn(
              'flex gap-x-3 gap-y-0.5 max-lg:flex-wrap',
              row.fullWidth && 'max-lg:flex-col',
            )}
          >
            <dt className="w-32 max-w-full shrink-0 text-muted-foreground">
              {row.label}
            </dt>
            <dd className="min-w-0 break-words text-foreground">{row.value}</dd>
          </div>
        ))}
      <div
        className={cn(
          'flex gap-x-3 gap-y-0.5 max-lg:flex-wrap lg:col-span-2',
          notes && 'max-lg:flex-col',
        )}
      >
        <dt className="w-32 max-w-full shrink-0 text-muted-foreground">
          Notes
        </dt>
        <dd className="min-w-0 text-foreground">
          {notes ? (
            <ClampedNotes notes={notes} />
          ) : (
            <span className="text-muted-foreground/60">No notes...</span>
          )}
        </dd>
      </div>
    </dl>
  )
}

function ClampedNotes({ notes }: { notes: string }) {
  const textRef = useRef<HTMLParagraphElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)

  useLayoutEffect(() => {
    const text = textRef.current
    if (!text || expanded) return
    const measure = () => setOverflows(text.scrollHeight > text.clientHeight)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [notes, expanded])

  return (
    <>
      <p
        ref={textRef}
        className={cn(
          'whitespace-pre-wrap break-words',
          !expanded && 'max-lg:line-clamp-4',
        )}
      >
        {notes}
      </p>
      {overflows && !expanded && (
        <button
          type="button"
          className="mt-1 font-medium text-primary underline-offset-4 hover:underline"
          onClick={(e) => {
            e.stopPropagation()
            setExpanded(true)
          }}
        >
          Show more
        </button>
      )}
    </>
  )
}
