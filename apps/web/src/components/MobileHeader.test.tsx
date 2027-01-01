import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SIGN_OUT_FAILED } from '@/hooks/use-sign-out'
import MobileHeader from './MobileHeader'
import type { ReactNode } from 'react'

function renderHeader(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  )
}

const session = {
  user: { name: 'Test User', email: 'test@example.com', image: null },
}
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

// Render the Radix Popover inline so its content is queryable in jsdom.
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PopoverTrigger: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  PopoverContent: ({ children }: { children: ReactNode }) => (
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

describe('MobileHeader', () => {
  it('shows the title, account details, and signs out when signed in', async () => {
    renderHeader(<MobileHeader session={session} />)

    expect(screen.getByText('Coffee Companion')).toBeTruthy()
    expect(screen.getByText('Test User')).toBeTruthy()
    expect(screen.getByText('test@example.com')).toBeTruthy()
    // Avatar fallback initial when there is no image.
    expect(screen.getByText('T')).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'Account' }).getAttribute('href'),
    ).toBe('/account')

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
    renderHeader(<MobileHeader session={session} />)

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
    renderHeader(<MobileHeader session={session} />)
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

  it('shows the account picture when the session carries one', () => {
    const { container } = renderHeader(
      <MobileHeader
        session={{
          user: { ...session.user, image: 'https://example.com/avatar.png' },
        }}
      />,
    )

    // The avatar mock renders a decorative img (empty alt), so it has no
    // accessible role to query by.
    const avatar = container.querySelector('img')
    expect(avatar?.getAttribute('src')).toBe('https://example.com/avatar.png')
  })
})
