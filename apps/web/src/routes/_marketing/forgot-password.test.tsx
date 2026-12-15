import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ForgotPasswordScreen } from './forgot-password'

describe('ForgotPasswordScreen', () => {
  it('offers no reset form while password sign-in emails are not set up', () => {
    render(<ForgotPasswordScreen open={false} requestReset={vi.fn()} />)

    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Send link' })).toBeNull()
    expect(
      screen.getByText(/Password reset emails aren't available yet/),
    ).toBeTruthy()
    expect(screen.queryByText(/Password sign-in isn't available/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toBeTruthy()
  })

  it('lets the person try again when the request never reaches the server', async () => {
    render(
      <ForgotPasswordScreen
        open
        requestReset={async () => {
          throw new TypeError('Failed to fetch')
        }}
      />,
    )

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ada@example.com' },
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send link' }))
    })

    expect(screen.getByText('Something went wrong. Try again.')).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Send link' })
        .hasAttribute('disabled'),
    ).toBe(false)

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ada@example.org' },
    })

    expect(screen.queryByText('Something went wrong. Try again.')).toBeNull()
  })
})
