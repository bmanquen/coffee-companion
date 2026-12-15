export type SignInSearch = {
  redirect?: string
  mode?: 'sign-up'
}

const SITE = 'https://coffeecompanion.invalid'

export function sameSitePath(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/')) return undefined
  let url: URL
  try {
    url = new URL(value, SITE)
  } catch {
    return undefined
  }
  if (url.origin !== SITE || url.pathname.startsWith('//')) return undefined
  return `${url.pathname}${url.search}${url.hash}`
}

export function signInFromSearch(
  search: Record<string, unknown>,
): SignInSearch {
  const redirect = sameSitePath(search.redirect)
  return {
    ...(redirect ? { redirect } : {}),
    ...(search.mode === 'sign-up' ? { mode: search.mode } : {}),
  }
}

export function signInPath(redirect: string | undefined) {
  const kept = sameSitePath(redirect)
  return kept
    ? `/sign-in?${new URLSearchParams({ redirect: kept }).toString()}`
    : '/sign-in'
}
