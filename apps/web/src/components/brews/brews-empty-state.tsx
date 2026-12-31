import { Link } from '@tanstack/react-router'
import { BrewSetupChecklist, useBrewSetup } from '@/components/brews/brew-setup'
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
  const steps = useBrewSetup(method)
  if (steps) return <BrewSetupChecklist method={method} steps={steps} />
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
