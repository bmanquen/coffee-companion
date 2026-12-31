import { Link } from '@tanstack/react-router'
import {
  BrewSetupChecklist,
  SETUP_LOAD_FAILED,
  useBrewSetup,
} from '@/components/brews/brew-setup'
import { Button } from '@/components/ui/button'
import type { BrewSetupMethod } from '@coffee-companion/brew-display'
import type { LinkProps } from '@tanstack/react-router'

// The empty state for a /brews method section — "No X yet. Log your first …."
// Shared by every method's section (espresso/aeropress/pourover/frenchpress/
// cold brew), which differ only in the message, the new-brew route, and the
// call-to-action label.
export function BrewsEmptyState({
  method,
  message,
  to,
  linkLabel,
}: {
  method: BrewSetupMethod
  message: string
  to: LinkProps['to']
  linkLabel: string
}) {
  const setup = useBrewSetup(method)
  if (setup.status === 'pending') return null
  if (setup.status === 'failed') {
    return (
      <div role="alert" className="flex items-center gap-3 text-sm">
        <p className="text-destructive">{SETUP_LOAD_FAILED}</p>
        <Button
          variant="outline"
          size="sm"
          disabled={setup.retrying}
          onClick={setup.retry}
        >
          Try again
        </Button>
      </div>
    )
  }
  if (setup.steps) {
    return <BrewSetupChecklist method={method} steps={setup.steps} />
  }
  return (
    <p className="text-sm text-muted-foreground">
      {message}{' '}
      <Link to={to} className="underline">
        {linkLabel}
      </Link>
      .
    </p>
  )
}
