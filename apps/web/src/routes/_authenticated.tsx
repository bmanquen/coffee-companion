import {
  Outlet,
  createFileRoute,
  redirect,
  useLocation,
  useRouter,
} from '@tanstack/react-router'
import { shelfSizes } from '@coffee-companion/api/lib/plan'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import BottomNav from '@/components/BottomNav'
import MobileHeader from '@/components/MobileHeader'
import Navigation from '@/components/Navigation'
import { RenewalFailedNotice } from '@/components/renewal-failed-notice'
import {
  SEAL_TOAST_TITLE,
  sealToastCopy,
} from '@/components/coffees/shelf-notice'
import { identifyUser, identityFrom } from '@/lib/analytics'
import { authClient } from '@/lib/auth-client'
import { isPendingDeletion } from '@/lib/pending-deletion'
import { getForwardedHeaders } from '@/lib/request-headers'
import { sentryUserFrom } from '@/lib/sentry'
import { setSentryUser } from '@/lib/sentry-client'
import { useTRPC } from '@/integrations/trpc/react'

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async () => {
    // Forward the cookie during SSR so the session resolves on direct loads of
    // authenticated routes (not just via client-side navigation).
    const headers = await getForwardedHeaders()
    const { data: session } = await authClient.getSession({
      fetchOptions: { headers },
    })
    if (!session) {
      throw redirect({ to: '/' })
    }
    if (isPendingDeletion(session.user)) {
      throw redirect({ to: '/restore-account' })
    }
    return { session }
  },
  component: AuthenticatedLayout,
})

// Once per browser: the first Seal is news, every one after it is not.
const SEAL_TOAST_SEEN = 'coffee-companion:seal-toast-seen'

// The signed-in app's chrome. It hangs off this layout rather than the root
// shell so public routes never mount it — the root document is now bare, and
// each layout brings its own <main>.
export function AuthenticatedLayout() {
  const { session } = Route.useRouteContext()
  const { id: userId } = identityFrom(session)
  const router = useRouter()
  const {
    data: browserSession,
    isPending: browserSessionPending,
    error: browserSessionError,
  } = authClient.useSession()
  const mountedUserId = useRef(userId)
  const browserUserId =
    browserSessionPending || browserSessionError
      ? undefined
      : (browserSession?.user.id ?? null)
  const switchedAccount =
    userId !== mountedUserId.current ||
    (typeof browserUserId === 'string' && browserUserId !== userId)

  useEffect(() => {
    if (switchedAccount) window.location.reload()
  }, [switchedAccount])

  useEffect(() => {
    if (browserUserId === null) void router.invalidate()
  }, [browserUserId])

  if (switchedAccount) return null

  return (
    <SignedInApp
      session={session}
      chromeSession={
        browserSession?.user.id === userId ? browserSession : session
      }
    />
  )
}

function SignedInApp({
  session,
  chromeSession,
}: {
  session: { user: { id: string } }
  chromeSession: {
    user: { name: string; email: string; image?: string | null }
  }
}) {
  const trpc = useTRPC()
  // Not suspended on: a failing renewal is worth saying wherever the user is,
  // but never worth holding the whole app up for.
  const { data: plan } = useQuery(trpc.plan.current.queryOptions())
  const planId = plan?.plan
  const pathname = useLocation({ select: (location) => location.pathname })
  // Only a limited Plan has a Shelf to fall off.
  const { data: shelf, refetch: refetchShelf } = useQuery({
    ...trpc.coffee.shelf.queryOptions(),
    enabled: planId !== undefined && shelfSizes[planId] !== null,
  })
  // Keyed on the id, not the session object, which beforeLoad rebuilds on
  // every navigation.
  const { id: userId } = identityFrom(session)

  // Memory persistence starts anonymous on every load. Identify the account
  // as soon as we have it; attach the plan when the query resolves.
  useEffect(() => {
    identifyUser({ id: userId }, planId ? { plan: planId } : undefined)
  }, [userId, planId])

  useEffect(() => {
    void setSentryUser(sentryUserFrom(session))
    // Leaving this layout is the other way to stop being signed in: an expired
    // session redirects out of it without going near the sign-out helper.
    return () => {
      void setSentryUser(null)
    }
  }, [userId])

  // A save navigates away, so reading the Shelf on each page catches the
  // Brew that pushed a Coffee off it.
  useEffect(() => {
    if (planId && shelfSizes[planId] !== null)
      void refetchShelf({ cancelRefetch: false })
  }, [pathname, planId])

  const sealToastShown = useRef(false)
  useEffect(() => {
    if (!shelf || shelf.total <= shelf.size || sealToastShown.current) return
    sealToastShown.current = true
    // Best effort: a browser that refuses storage still hears it once a visit.
    try {
      if (localStorage.getItem(SEAL_TOAST_SEEN)) return
      localStorage.setItem(SEAL_TOAST_SEEN, '1')
    } catch {}
    toast(SEAL_TOAST_TITLE, {
      description: sealToastCopy(shelf.size),
      classNames: { title: 'font-semibold!' },
    })
  }, [shelf])

  return (
    <>
      <Navigation session={chromeSession} />
      <MobileHeader session={chromeSession} />
      <main className="@container px-3 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:ml-60 lg:px-6 lg:pt-8 lg:pb-8">
        {plan?.renewalFailing && (
          <div className="pt-3">
            <RenewalFailedNotice />
          </div>
        )}
        <Outlet />
      </main>
      <BottomNav />
    </>
  )
}
