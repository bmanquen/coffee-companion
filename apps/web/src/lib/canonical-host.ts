import { bareDomainOrigin } from '@coffee-companion/api/lib/auth-origins'

function isPageLoad(request: Request, url: URL) {
  if (request.method.toUpperCase() !== 'GET') return false
  return url.pathname !== '/api' && !url.pathname.startsWith('/api/')
}

export function withCanonicalHost<
  TEntry extends {
    fetch: (
      request: Request,
      ...rest: Array<unknown>
    ) => Response | Promise<Response>
  },
>(entry: TEntry, canonicalURL: string | undefined): TEntry {
  const bare = canonicalURL ? bareDomainOrigin(canonicalURL) : undefined
  if (!canonicalURL || !bare) return entry
  const bareHost = new URL(bare).host
  const canonical = new URL(canonicalURL).origin
  return {
    ...entry,
    async fetch(request: Request, ...rest: Array<unknown>) {
      const url = new URL(request.url)
      if (url.host !== bareHost || !isPageLoad(request, url)) {
        return entry.fetch(request, ...rest)
      }
      return new Response(null, {
        status: 301,
        statusText: 'Moved Permanently',
        headers: {
          location: `${canonical}${url.pathname}${url.search}`,
          'content-type': 'text/plain;charset=UTF-8',
        },
      })
    },
  }
}
