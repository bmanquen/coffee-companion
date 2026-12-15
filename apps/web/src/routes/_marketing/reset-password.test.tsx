import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ResetPasswordScreen } from './reset-password'

describe('ResetPasswordScreen', () => {
  it('lets the person try again when the request never reaches the server', async () => {
    render(
      <ResetPasswordScreen
        token="token-1"
        resetPassword={async () => {
          throw new TypeError('Failed to fetch')
        }}
      />,
    )

    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'pw-12345678' },
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Set password' }))
    })

    expect(screen.getByText('Something went wrong. Try again.')).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Set password' })
        .hasAttribute('disabled'),
    ).toBe(false)

    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'pw-87654321' },
    })

    expect(screen.queryByText('Something went wrong. Try again.')).toBeNull()
  })
})
