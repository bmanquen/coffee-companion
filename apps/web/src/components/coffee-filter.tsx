import { defaultFilter } from 'cmdk'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { cn } from '@/lib/utils'

export type CoffeeFilterOption = {
  value: string
  label: string
}

// Coffee items are valued by id, so search only their label keywords.
function matchLabel(value: string, search: string, keywords?: Array<string>) {
  return keywords?.length
    ? defaultFilter('', search, keywords)
    : defaultFilter(value, search)
}

/**
 * Standalone coffee picker used to filter list pages. Mirrors the look of the
 * form `SearchSelect` but is not bound to a form field. An empty `value` means
 * "All coffees" (no filter).
 */
export function CoffeeFilter({
  options,
  value,
  onChange,
}: {
  options: Array<CoffeeFilterOption>
  value: string
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const selected = options.find((o) => o.value === value)

  const handleSelect = (next: string) => {
    onChange(next === value ? '' : next)
    setOpen(false)
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full sm:w-64"
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget)) {
          setOpen(false)
        }
      }}
    >
      <button
        type="button"
        className={cn(
          'flex min-h-9 w-full cursor-pointer items-center justify-between rounded-md border bg-transparent px-3 py-1.5 text-sm',
          selected ? 'text-foreground' : 'text-muted-foreground',
        )}
        onClick={() => setOpen(!open)}
      >
        <span className="min-w-0 wrap-anywhere">
          {selected ? selected.label : 'All coffees'}
        </span>
        <ChevronDownIcon className="size-4 opacity-50" />
      </button>
      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover shadow-md">
          <Command filter={matchLabel}>
            <CommandInput placeholder="Search coffees..." autoFocus />
            <CommandList>
              <CommandEmpty>No coffees found.</CommandEmpty>
              <CommandGroup className="@max-3xs:px-0.5">
                <CommandItem
                  className="@max-3xs:gap-1 @max-3xs:px-1"
                  value="All coffees"
                  onSelect={() => handleSelect('')}
                >
                  <CheckIcon
                    className={cn(
                      'size-4',
                      value === '' ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                  All coffees
                </CommandItem>
                {options.map((option) => (
                  <CommandItem
                    className="@max-3xs:gap-1 @max-3xs:px-1"
                    // cmdk reads keywords only when an item mounts, so a
                    // renamed coffee remounts to be found by its new label.
                    key={`${option.value}:${option.label}`}
                    // Ids, so two coffees with the same label stay separately
                    // selectable; the label is what search matches.
                    value={`coffee:${option.value}`}
                    keywords={[option.label]}
                    onSelect={() => handleSelect(option.value)}
                  >
                    <CheckIcon
                      className={cn(
                        'size-4',
                        value === option.value ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                    <span className="min-w-0 wrap-anywhere">
                      {option.label}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </div>
      )}
    </div>
  )
}
