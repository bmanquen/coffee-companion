import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SIGN_OUT_FAILED } from '@/hooks/use-sign-out'
import Navigation from './Navigation'
import type { ReactNode } from 'react'

function renderNav(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  )
}

const authState = vi.hoisted(
  (): { session: { user: { name: string; image: string | null } } | null } => ({
    session: null,
  }),
)
const interactOutside = vi.hoisted(() => ({ prevented: 0 }))
const mocks = vi.hoisted(() => ({
  signInSocial: vi.fn(),
  signOut: vi.fn(async () => ({})),
  navigate: vi.fn(),
  resetAnalytics: vi.fn(),
  setSentryUser: vi.fn(),
}))

vi.mock('@/lib/analytics', () => ({
  resetAnalytics: mocks.resetAnalytics,
}))

vi.mock('@/lib/sentry-client', () => ({
  setSentryUser: mocks.setSentryUser,
}))

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    useSession: () => ({ data: authState.session }),
    signIn: { social: mocks.signInSocial },
    signOut: mocks.signOut,
  },
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => mocks.navigate,
}))

// Mock the Radix Sheet so its content renders inline (no browser-only APIs).
vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SheetTrigger: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  SheetContent: ({
    children,
    onInteractOutside,
  }: {
    children: ReactNode
    onInteractOutside?: (e: { preventDefault: () => void }) => void
  }) => (
    <div>
      {/* Radix fires this when the user clicks away; expose it so the
          component's own handling is observable. */}
      <button
        type="button"
        data-testid="interact-outside"
        onClick={() =>
          onInteractOutside?.({
            preventDefault: () => interactOutside.prevented++,
          })
        }
      />
      {children}
    </div>
  ),
  _unusedSheetContent: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
}))

vi.mock('@/components/ui/avatar', () => ({
  Avatar: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  AvatarImage: ({ src }: { src?: string }) => <img alt="" src={src} />,
  AvatarFallback: ({ children }: { children?: ReactNode }) => (
    <span>{children}</span>
  ),
}))

describe('Navigation', () => {
  it('shows authenticated links and the user, and signs out', async () => {
    authState.session = { user: { name: 'Test User', image: null } }
    renderNav(<Navigation open setOpen={() => {}} />)

    expect(screen.getByRole('link', { name: 'Coffee' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Brews' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Equipment' })).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'Account' }).getAttribute('href'),
    ).toBe('/account')
    expect(screen.getByText('Test User')).toBeTruthy()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }))
    })
    expect(mocks.signOut).toHaveBeenCalled()
    expect(mocks.resetAnalytics).toHaveBeenCalledOnce()
    expect(mocks.resetAnalytics.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.signOut.mock.invocationCallOrder[0],
    )
    expect(mocks.setSentryUser).toHaveBeenCalledWith(null)
    expect(mocks.setSentryUser.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.signOut.mock.invocationCallOrder[0],
    )
    expect(mocks.navigate).toHaveBeenCalledWith({ to: '/' })
  })

  it('shows an error when sign-out fails', async () => {
    authState.session = { user: { name: 'Test User', image: null } }
    mocks.navigate.mockClear()
    mocks.signOut.mockResolvedValueOnce({ error: { message: 'nope' } })
    renderNav(<Navigation open setOpen={() => {}} />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }))
    })

    expect(screen.getByRole('alert').textContent).toBe(SIGN_OUT_FAILED)
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('allows one sign-out attempt at a time, and a retry after it fails', async () => {
    authState.session = { user: { name: 'Test User', image: null } }
    mocks.signOut.mockClear()
    let fail: () => void = () => {}
    mocks.signOut.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          fail = () => resolve({ error: { message: 'nope' } })
        }),
    )
    renderNav(<Navigation open setOpen={() => {}} />)
    const button = screen.getByRole('button', { name: 'Sign Out' })

    await act(async () => {
      fireEvent.click(button)
    })
    await act(async () => {
      fireEvent.click(button)
    })
    expect(mocks.signOut).toHaveBeenCalledOnce()
    expect(button).toHaveProperty('disabled', true)

    await act(async () => {
      fail()
    })
    expect(screen.getByRole('alert').textContent).toBe(SIGN_OUT_FAILED)
    expect(button).toHaveProperty('disabled', false)
  })

  it('takes the user to their account from their avatar and name', () => {
    authState.session = { user: { name: 'Test User', image: null } }
    const setOpen = vi.fn()
    renderNav(<Navigation open setOpen={setOpen} />)

    const link = screen.getByRole('link', { name: /Test User/ })
    expect(link.getAttribute('href')).toBe('/account')
    expect(link.textContent).toContain('T')

    fireEvent.click(link)
    expect(setOpen).toHaveBeenCalledWith(false)
  })

  it('closes the drawer when any nav link is selected', () => {
    authState.session = { user: { name: 'Test User', image: null } }
    const setOpen = vi.fn()
    renderNav(<Navigation open setOpen={setOpen} />)

    for (const name of ['Home', 'Coffee', 'Brews', 'Equipment', 'Account']) {
      fireEvent.click(screen.getByRole('link', { name }))
    }
    expect(setOpen).toHaveBeenCalledTimes(5)
    expect(setOpen).toHaveBeenCalledWith(false)
  })

  it('shows sign-in and no authenticated links when signed out', async () => {
    authState.session = null
    renderNav(<Navigation open setOpen={() => {}} />)

    expect(screen.queryByRole('link', { name: 'Coffee' })).toBeNull()
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Sign in with Google' }),
      )
    })
    expect(mocks.signInSocial).toHaveBeenCalledWith({ provider: 'google' })
  })

  // The drawer is dismissed by its own close control, not by clicking away —
  // otherwise a mis-click while reading the nav would collapse it.
  it('refuses to close on an interaction outside it', () => {
    authState.session = { user: { name: 'Test User', image: null } }
    interactOutside.prevented = 0
    renderNav(<Navigation open setOpen={() => {}} />)

    fireEvent.click(screen.getByTestId('interact-outside'))

    expect(interactOutside.prevented).toBe(1)
  })
})
