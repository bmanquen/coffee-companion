import { Link, useNavigate } from '@tanstack/react-router'
import { Bean, Coffee, Home, Menu, UserRound, Wrench } from 'lucide-react'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { SIGN_OUT_FAILED, useSignOut } from '@/hooks/use-sign-out'
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar'
import { Button } from './ui/button'
import { Sheet, SheetContent, SheetTrigger } from './ui/sheet'

interface NavigationProps {
  open: boolean
  setOpen: (open: boolean) => void
}

export default function Navigation({ open, setOpen }: NavigationProps) {
  const { data: session } = authClient.useSession()
  const signOut = useSignOut()
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)

  const navigate = useNavigate()
  const handleSignIn = () => {
    void navigate({ to: '/sign-in' })
  }

  const initial = session?.user.name.charAt(0).toUpperCase() ?? '?'

  return (
    <Sheet open={open} onOpenChange={setOpen} modal={false}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open menu"
          className="hidden lg:inline-flex"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="w-64 px-2 shadow-lg"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <nav className="flex flex-col gap-2 mt-10 h-full">
          <Link
            className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-primary/40 data-[status=active]:bg-primary data-[status=active]:text-white data-[status=active]:font-medium"
            to="/dashboard"
            activeOptions={{ exact: true }}
            onClick={() => setOpen(false)}
          >
            <Home className="h-5 w-5" />
            Home
          </Link>
          {session && (
            <>
              <Link
                className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-primary/40 data-[status=active]:bg-primary data-[status=active]:text-white data-[status=active]:font-medium"
                to="/coffees"
                onClick={() => setOpen(false)}
              >
                <Bean className="h-5 w-5" />
                Coffee
              </Link>
              <Link
                className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-primary/40 data-[status=active]:bg-primary data-[status=active]:text-white data-[status=active]:font-medium"
                to="/brews"
                onClick={() => setOpen(false)}
              >
                <Coffee className="h-5 w-5" />
                Brews
              </Link>
              <Link
                className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-primary/40 data-[status=active]:bg-primary data-[status=active]:text-white data-[status=active]:font-medium"
                to="/equipment"
                onClick={() => setOpen(false)}
              >
                <Wrench className="h-5 w-5" />
                Equipment
              </Link>
              <Link
                className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-primary/40 data-[status=active]:bg-primary data-[status=active]:text-white data-[status=active]:font-medium"
                to="/account"
                onClick={() => setOpen(false)}
              >
                <UserRound className="h-5 w-5" />
                Account
              </Link>
            </>
          )}
          {session ? (
            <>
              <div className="flex justify-between items-center gap-2 mt-auto mb-4">
                <Link
                  className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-primary/40"
                  to="/account"
                  onClick={() => setOpen(false)}
                >
                  <Avatar>
                    {session.user.image ? (
                      <AvatarImage src={session.user.image} />
                    ) : null}
                    <AvatarFallback>{initial}</AvatarFallback>
                  </Avatar>
                  {session.user.name}
                </Link>
                <Button
                  variant="outline"
                  // One attempt at a time, so an earlier failure cannot show while a
                  // later attempt is still pending.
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
              {signOutError ? <p role="alert">{signOutError}</p> : null}
            </>
          ) : (
            <Button className="mt-auto mb-4" onClick={handleSignIn}>
              Sign in
            </Button>
          )}
        </nav>
      </SheetContent>
    </Sheet>
  )
}
