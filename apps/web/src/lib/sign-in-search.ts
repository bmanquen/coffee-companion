export type SignInSearch = {
  redirect?: string
  mode?: 'sign-up'
}

export function isSameSitePath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.startsWith('/\\')
  )
}

export function signInFromSearch(
  search: Record<string, unknown>,
): SignInSearch {
  return {
    ...(isSameSitePath(search.redirect) ? { redirect: search.redirect } : {}),
    ...(search.mode === 'sign-up' ? { mode: search.mode } : {}),
  }
}
