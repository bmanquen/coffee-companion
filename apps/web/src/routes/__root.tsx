import { Suspense, lazy } from 'react'
import {
  HeadContent,
  Scripts,
  createRootRouteWithContext,
} from '@tanstack/react-router'
import { Toaster } from 'sonner'

import { RootError } from '@/components/root-error'
import appCss from '../styles.css?url'

import type { QueryClient } from '@tanstack/react-query'

import type { TRPCRouter } from '@coffee-companion/api/trpc/router'
import type { TRPCOptionsProxy } from '@trpc/tanstack-react-query'

interface MyRouterContext {
  queryClient: QueryClient

  trpc: TRPCOptionsProxy<TRPCRouter>
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  errorComponent: RootError,
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      {
        name: 'theme-color',
        content: '#faf6f1',
      },
      {
        title: 'Coffee Companion',
      },
    ],
    links: [
      {
        rel: 'stylesheet',
        href: appCss,
      },
      // The tab reads rel=icon. The manifest lists favicon.ico for install,
      // not the tab, so a bean in the PNGs never showed up here.
      {
        rel: 'icon',
        href: '/favicon.ico',
        type: 'image/x-icon',
      },
      // The manifest shipped unreferenced until now, so its scaffold defaults
      // were never anyone's app identity. Linked here so the corrected name and
      // icons actually apply.
      {
        rel: 'manifest',
        href: '/manifest.json',
      },
    ],
  }),

  shellComponent: RootDocument,
})

const Devtools = import.meta.env.DEV
  ? lazy(() =>
      import('../integrations/devtools').then((module) => ({
        default: module.Devtools,
      })),
    )
  : () => null

// The bare document. Navigation chrome deliberately lives in the authenticated
// layout, not here, so public routes render without furniture meant for users
// who are already signed in. Each layout supplies its own <main>.
function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Toaster
          position="bottom-center"
          richColors
          mobileOffset={{ bottom: 'calc(16px + env(safe-area-inset-bottom))' }}
        />
        {import.meta.env.DEV ? (
          <Suspense>
            <Devtools />
          </Suspense>
        ) : null}
        <Scripts />
      </body>
    </html>
  )
}
