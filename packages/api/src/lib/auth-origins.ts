import { isDevOrTestRuntime } from './runtime-env'

export const APP_SCHEME_ORIGIN = 'coffeecompanion://'
export const EXPO_DEV_ORIGIN = 'exp://'
export const EXPO_DEV_CLIENT_ORIGIN = 'exp+coffee-companion://'

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1'])
const ANDROID_EMULATOR_HOST = '10.0.2.2'
const LOOPBACK_ALIAS_HOSTS = ['localhost', '127.0.0.1', ANDROID_EMULATOR_HOST]

function loopbackAliasOrigins(baseURL: string): Array<string> {
  try {
    const url = new URL(baseURL)
    if (
      !LOOPBACK_HOSTS.has(url.hostname) &&
      url.hostname !== ANDROID_EMULATOR_HOST
    ) {
      return []
    }
    return LOOPBACK_ALIAS_HOSTS.map((host) => {
      url.hostname = host
      return url.origin
    })
  } catch {
    return []
  }
}

// Expo’s bundler speaks exp://. The development client uses exp+<slug>://.
// Those origins are development clients, not a production install, so only
// development and test treat them as trusted. A loopback BETTER_AUTH_URL is
// reached as localhost, 127.0.0.1 (adb reverse), or 10.0.2.2 under the same
// allow-list.
export function trustedAuthOrigins(
  baseURL: string,
  env: { NODE_ENV?: string } = process.env,
): Array<string> {
  if (!isDevOrTestRuntime(env)) {
    return [baseURL, APP_SCHEME_ORIGIN, ...bareDomainOrigins(baseURL)]
  }
  const origins = [
    baseURL,
    APP_SCHEME_ORIGIN,
    EXPO_DEV_ORIGIN,
    EXPO_DEV_CLIENT_ORIGIN,
    ...bareDomainOrigins(baseURL),
  ]
  for (const origin of loopbackAliasOrigins(baseURL)) {
    if (!origins.includes(origin)) origins.push(origin)
  }
  return origins
}

export function bareDomainOrigin(baseURL: string): string | undefined {
  try {
    const url = new URL(baseURL)
    if (!url.hostname.startsWith('www.')) return undefined
    url.hostname = url.hostname.slice('www.'.length)
    return url.origin
  } catch {
    return undefined
  }
}

function bareDomainOrigins(baseURL: string): Array<string> {
  const bare = bareDomainOrigin(baseURL)
  return bare ? [bare] : []
}
