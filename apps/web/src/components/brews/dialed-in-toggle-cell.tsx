import { Crosshair } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useDeviceDialedIn } from '@/hooks/use-device-dialed-in'
import { cn } from '@/lib/utils'
import type { BrewingMethod } from '@coffee-companion/api/lib/dialed-in-brew'

export function DialedInToggleCell({
  dialedIn,
  onToggle,
  onLabel,
  offLabel,
}: {
  dialedIn: boolean
  onToggle: () => void
  onLabel: string
  offLabel: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant={dialedIn ? 'default' : 'ghost'}
          size={dialedIn ? 'sm' : 'icon-sm'}
          className={cn(
            dialedIn &&
              'rounded-full lg:size-8 lg:rounded-md lg:has-[>svg]:px-0',
          )}
          aria-label={dialedIn ? onLabel : offLabel}
          aria-pressed={dialedIn}
          onClick={onToggle}
        >
          <Crosshair className="h-4 w-4" />
          {dialedIn && <span className="lg:hidden">Dialed-in</span>}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {dialedIn ? 'Dialed-in. Click to clear.' : 'Mark as dialed-in'}
      </TooltipContent>
    </Tooltip>
  )
}

export function BrewDialedInCell({
  brewingMethod,
  brew,
}: {
  brewingMethod: BrewingMethod
  brew: {
    id: string
    brewingDeviceId: string | null
    isDialedIn: boolean
    sealed: boolean
    coffee: { name: string }
  }
}) {
  const { toggle } = useDeviceDialedIn(brewingMethod)
  if (brew.sealed) return null

  return (
    <DialedInToggleCell
      dialedIn={brew.isDialedIn}
      onLabel={`Dialed in ${brew.coffee.name} — clear`}
      offLabel={`Mark ${brew.coffee.name} as dialed in`}
      onToggle={() => toggle(brew)}
    />
  )
}
