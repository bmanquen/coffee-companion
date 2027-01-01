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

const session = { user: { name: 'Test User', image: null } }
const mocks = vi.hoisted(() => ({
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

vi.mock('@/components/ui/avatar', () => ({
  Avatar: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  AvatarImage: ({ src }: { src?: string }) => <img alt="" src={src} />,
  AvatarFallback: ({ children }: { children?: ReactNode }) => (
    <span>{children}</span>
  ),
}))

describe('Navigation', () => {
  it('shows authenticated links and the user, and signs out', async () => {
    renderNav(<Navigation session={session} />)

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
    mocks.navigate.mockClear()
    mocks.signOut.mockResolvedValueOnce({ error: { message: 'nope' } })
    renderNav(<Navigation session={session} />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }))
    })

    expect(screen.getByRole('alert').textContent).toBe(SIGN_OUT_FAILED)
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('allows one sign-out attempt at a time, and a retry after it fails', async () => {
    mocks.signOut.mockClear()
    let fail: () => void = () => {}
    mocks.signOut.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          fail = () => resolve({ error: { message: 'nope' } })
        }),
    )
    renderNav(<Navigation session={session} />)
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
    renderNav(<Navigation session={session} />)

    const link = screen.getByRole('link', { name: /Test User/ })
    expect(link.getAttribute('href')).toBe('/account')
    expect(link.textContent).toContain('T')
  })
})
