import { resolve } from 'node:path'
import { act } from '@testing-library/react-native'
import { router } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { useState } from 'react'
import { App } from '../App'
import type { ReactElement } from 'react'
import type { Apis } from '../App'
import type { Auth } from '../auth/use-auth'

const APP_DIR = resolve(__dirname, '../../app')

export async function renderApp(
  element: ReactElement,
  { initialUrl = '/' }: { initialUrl?: string } = {},
) {
  let show: (next: ReactElement) => void = () => {}
  function Root() {
    const [current, setCurrent] = useState(element)
    show = setCurrent
    return current
  }
  const view = await renderRouter(
    { appDir: APP_DIR, overrides: { _layout: Root } },
    { initialUrl },
  )
  return {
    ...view,
    rerender: async (next: ReactElement) => {
      await act(() => {
        show(next)
      })
    },
  }
}

export function signedInAuth({
  userId,
  name,
  onSignOut = () => {},
  signOutError = null,
  deletedAt = null,
  onRefreshSession = () => {},
}: {
  userId: string
  name: string
  onSignOut?: () => void
  signOutError?: string | null
  deletedAt?: Date | null
  onRefreshSession?: () => void
}): Auth {
  return {
    session: {
      user: { id: userId, name, email: `${userId}@example.com`, deletedAt },
    },
    refreshSession: () => {
      onRefreshSession()
      return Promise.resolve()
    },
    loading: false,
    busy: false,
    error: signOutError ? { title: signOutError } : null,
    mode: 'sign-in',
    showApple: true,
    setMode: () => {},
    signInGoogle: async () => {},
    signInApple: async () => {},
    signInE2E: async () => {},
    signInEmail: async () => {},
    signUpEmail: async () => {},
    emailSentTo: null,
    clearEmailSent: () => {},
    clearError: () => {},
    signOut: () => {
      onSignOut()
      return Promise.resolve()
    },
  }
}

export function SignedInHome({
  userId,
  name,
  onSignOut,
  signOutError,
  deletedAt,
  onRefreshSession,
  ...apis
}: {
  userId: string
  name: string
  onSignOut?: () => void
  signOutError?: string | null
  deletedAt?: Date | null
  onRefreshSession?: () => void
} & Partial<Apis>) {
  return (
    <App
      auth={signedInAuth({
        userId,
        name,
        onSignOut,
        signOutError,
        deletedAt,
        onRefreshSession,
      })}
      {...apis}
    />
  )
}

function screensIn(node: unknown, found: Array<Record<string, unknown>>) {
  if (Array.isArray(node)) {
    for (const child of node) screensIn(child, found)
    return found
  }
  if (typeof node !== 'object' || node === null) return found
  if ('type' in node && node.type === 'RNSScreen' && 'props' in node) {
    const { props } = node
    if (typeof props === 'object' && props !== null) found.push({ ...props })
  }
  if ('children' in node) screensIn(node.children, found)
  return found
}

export function backSwipeEnabled(view: { toJSON: () => unknown }) {
  return screensIn(view.toJSON(), []).at(-1)?.gestureEnabled
}

export async function openTab(path: '/' | '/coffees' | '/account') {
  await act(() => router.navigate(path))
}
