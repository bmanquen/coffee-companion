import { Link } from '@tanstack/react-router'
import { Coffee, Home, UserRound, Wrench } from 'lucide-react'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { SIGN_OUT_FAILED, useSignOut } from '@/hooks/use-sign-out'
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar'
import { Button } from './ui/button'
import { CoffeeBean } from './coffee-bean-icon'

const links = [
  { to: '/dashboard', label: 'Home', icon: Home, exact: true },
  { to: '/coffees', label: 'Coffee', icon: CoffeeBean, exact: false },
  { to: '/brews', label: 'Brews', icon: Coffee, exact: false },
  { to: '/equipment', label: 'Equipment', icon: Wrench, exact: false },
  { to: '/account', label: 'Account', icon: UserRound, exact: false },
] satisfies Array<{
  to: '/dashboard' | '/coffees' | '/brews' | '/equipment' | '/account'
  label: string
  icon: typeof Home
  exact: boolean
}>

export default function Navigation() {
  const { data: session } = authClient.useSession()
  const signOut = useSignOut()
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar px-3 py-4 text-sidebar-foreground lg:flex">
      <span className="px-3 py-2 font-semibold">Coffee Companion</span>
      <nav aria-label="Main" className="mt-4 flex flex-col gap-1">
        {links.map(({ to, label, icon: Icon, exact }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact, includeSearch: false }}
            className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-sidebar-accent data-[status=active]:bg-primary data-[status=active]:font-medium data-[status=active]:text-primary-foreground"
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
      {session ? (
        <div className="mt-auto flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Link
              to="/account"
              className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-sidebar-accent"
            >
              <Avatar className="shrink-0">
                {session.user.image ? (
                  <AvatarImage src={session.user.image} />
                ) : null}
                <AvatarFallback>
                  {session.user.name.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="truncate" title={session.user.name}>
                {session.user.name}
              </span>
            </Link>
            <Button
              variant="outline"
              size="sm"
              disabled={signingOut}
              onClick={() => {
                setSigningOut(true)
                setSignOutError(null)
                void signOut()
                  .catch(() => {
                    setSignOutError(SIGN_OUT_FAILED)
                  })
                  .finally(() => setSigningOut(false))
              }}
            >
              Sign Out
            </Button>
          </div>
          {signOutError ? (
            <p role="alert" className="text-sm text-destructive">
              {signOutError}
            </p>
          ) : null}
        </div>
      ) : null}
    </aside>
  )
}
