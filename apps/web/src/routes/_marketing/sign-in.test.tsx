import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { signInFromSearch, signInPath } from '@/lib/sign-in-search'
import { SignInScreen } from './sign-in'
import type { SignInOutcome, SignUpOutcome } from './sign-in'

function renderScreen({
  signUpOpen = true,
  initialMode = 'sign-in',
  signIn = vi.fn(async (): Promise<SignInOutcome> => ({ kind: 'signed-in' })),
  signUp = vi.fn(async (): Promise<SignUpOutcome> => ({ kind: 'check-email' })),
}: {
  signUpOpen?: boolean
  initialMode?: 'sign-in' | 'sign-up'
  signIn?: (email: string, password: string) => Promise<SignInOutcome>
  signUp?: (
    name: string,
    email: string,
    password: string,
  ) => Promise<SignUpOutcome>
} = {}) {
  render(
    <SignInScreen
      initialMode={initialMode}
      signUpOpen={signUpOpen}
      onGoogle={vi.fn()}
      signIn={signIn}
      signUp={signUp}
    />,
  )
  return { signIn, signUp }
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

async function press(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
}

describe('SignInScreen', () => {
  it('offers no way to create an account while password sign-up is closed', () => {
    renderScreen({ signUpOpen: false, initialMode: 'sign-up' })

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy()
    expect(screen.queryByLabelText('Name')).toBeNull()
    expect(
      screen.queryByRole('button', { name: /Create an account/ }),
    ).toBeNull()
    expect(screen.queryByRole('link', { name: 'Forgot password?' })).toBeNull()
  })

  it('creates an account and asks the person to check their email', async () => {
    const { signUp } = renderScreen({ initialMode: 'sign-up' })

    fill('Name', ' Ada ')
    fill('Email', ' ada@example.com ')
    fill('Password', 'correct horse')
    await press('Create account')

    expect(signUp).toHaveBeenCalledWith(
      'Ada',
      'ada@example.com',
      'correct horse',
    )
    expect(
      screen.getByRole('heading', { name: 'Check your email' }),
    ).toBeTruthy()
    expect(screen.getByText('ada@example.com')).toBeTruthy()
  })

  it('sends an unverified person to check their email instead of showing an error', async () => {
    renderScreen({ signIn: async () => ({ kind: 'unverified' }) })

    fill('Email', 'ada@example.com')
    fill('Password', 'correct horse')
    await press('Sign in')

    expect(
      screen.getByRole('heading', { name: 'Check your email' }),
    ).toBeTruthy()
  })

  it('shows why sign-in failed and keeps the form', async () => {
    renderScreen({
      signIn: async () => ({
        kind: 'failed',
        message: "That email and password don't match.",
      }),
    })

    fill('Email', 'ada@example.com')
    fill('Password', 'wrong')
    await press('Sign in')

    expect(
      screen.getByText("That email and password don't match."),
    ).toBeTruthy()
    expect(screen.getByLabelText('Password')).toBeTruthy()

    fill('Password', 'right')

    expect(
      screen.queryByText("That email and password don't match."),
    ).toBeNull()
  })

  it('lets the person try again when the request never reaches the server', async () => {
    renderScreen({
      signIn: async () => {
        throw new TypeError('Failed to fetch')
      },
    })

    fill('Email', 'ada@example.com')
    fill('Password', 'pw-12345678')
    await press('Sign in')

    expect(screen.getByText('Something went wrong. Try again.')).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Sign in' }).hasAttribute('disabled'),
    ).toBe(false)
  })
})

describe('signInFromSearch', () => {
  it.each([
    ['/pricing?interest=proPlus', '/pricing?interest=proPlus'],
    ['https://evil.example/', undefined],
    ['//evil.example/', undefined],
    ['/\\evil.example/', undefined],
    ['/\t/evil.example/', undefined],
    ['/\n/evil.example/', undefined],
    ['/.//evil.example/', undefined],
    ['/a/..//evil.example/', undefined],
    ['/%2e//evil.example/', undefined],
    ['/./\\evil.example/', undefined],
    ['pricing', undefined],
  ])('keeps only same-site redirects (%s)', (redirect, kept) => {
    expect(signInFromSearch({ redirect }).redirect).toBe(kept)
  })
})

describe('signInPath', () => {
  it('carries the return page back to sign-in so a cancelled Google sign-in keeps it', () => {
    const path = signInPath('/pricing?interest=proPlus')
    const url = new URL(path, 'https://example.test')

    expect(url.pathname).toBe('/sign-in')
    expect(
      signInFromSearch(Object.fromEntries(url.searchParams)).redirect,
    ).toBe('/pricing?interest=proPlus')
    expect(signInPath(undefined)).toBe('/sign-in')
  })
})
