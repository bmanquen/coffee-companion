import { execFileSync } from 'node:child_process'
import type { ExpoConfig } from 'expo/config'

export const GIT_SHORT_SHA_DIGITS = 7

type GitRunner = (
  file: string,
  args: ReadonlyArray<string>,
  options: { cwd: string; encoding: 'utf8' },
) => string

export function gitHeadShortSha(
  cwd = process.cwd(),
  run: GitRunner = execFileSync,
): string {
  return run('git', ['rev-parse', `--short=${GIT_SHORT_SHA_DIGITS}`, 'HEAD'], {
    cwd,
    encoding: 'utf8',
  }).trim()
}

export const VERIFY_APK_VERSION_ENV = 'VERIFY_APK_VERSION'

export const APP_VERSION = '1.0.0'

export function resolveApkVersion(
  env: { readonly [key: string]: string | undefined } = process.env,
  gitSha: () => string = gitHeadShortSha,
): string {
  const fromEnv = `${env[VERIFY_APK_VERSION_ENV] ?? ''}`.trim()
  if (fromEnv) return fromEnv
  try {
    return gitSha()
  } catch {
    return APP_VERSION
  }
}

const verifyStamp = `${process.env[VERIFY_APK_VERSION_ENV] ?? ''}`.trim()
const gitHead = resolveApkVersion()
const googleIosUrlScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME

// Expo 57 auto-opens the developer menu over the app; keep it closed for device E2E.
export const DEV_CLIENT_PLUGIN_CONFIG = {
  showMenuAtLaunch: false,
  skipOnboarding: true,
}

export const SPLASH_SCREEN_PLUGIN_CONFIG = {
  image: './assets/splash-icon.png',
  imageWidth: 288,
  resizeMode: 'contain',
  backgroundColor: '#faf6f1',
}

const plugins: NonNullable<ExpoConfig['plugins']> = [
  ['expo-splash-screen', SPLASH_SCREEN_PLUGIN_CONFIG],
  'expo-secure-store',
  'expo-apple-authentication',
  ['expo-dev-client', DEV_CLIENT_PLUGIN_CONFIG],
  'expo-web-browser',
  'expo-status-bar',
  'expo-router',
]
if (googleIosUrlScheme) {
  plugins.push([
    '@react-native-google-signin/google-signin',
    { iosUrlScheme: googleIosUrlScheme },
  ])
}

const config: ExpoConfig = {
  name: 'Coffee Companion',
  slug: 'coffee-companion',
  owner: 'bmanquen',
  scheme: 'coffeecompanion',
  version: verifyStamp || APP_VERSION,
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'dev.offbyonelabs.coffeecompanion',
    usesAppleSignIn: true,
    config: {
      usesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'dev.offbyonelabs.coffeecompanion',
    adaptiveIcon: {
      backgroundColor: '#faf6f1',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  extra: {
    eas: {
      projectId: 'ad0611e0-b86a-4353-93b3-5c4068b8df3a',
    },
    gitHead,
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
    googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  },
  plugins,
}

export default config
