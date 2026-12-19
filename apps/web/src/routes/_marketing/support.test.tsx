import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SupportPage } from './support'

describe('SupportPage', () => {
  it('gives an email address that opens a message to support', () => {
    render(<SupportPage />)

    const link = screen.getByRole('link', {
      name: 'support@coffeecompanion.app',
    })
    expect(link.getAttribute('href')).toBe('mailto:support@coffeecompanion.app')
  })

  it('says how to delete an account and that it can be restored', () => {
    render(<SupportPage />)

    const section = within(
      screen.getByRole('region', { name: 'Delete your account' }),
    )
    expect(section.getByText(/Delete account/)).toBeTruthy()
    expect(section.getByText(/30 days/)).toBeTruthy()
  })

  it("sends App Store subscribers to Apple's subscriptions page", () => {
    render(<SupportPage />)

    const link = within(
      screen.getByRole('region', { name: 'Manage or cancel Pro' }),
    ).getByRole('link', { name: /Apple/ })
    expect(link.getAttribute('href')).toBe(
      'https://apps.apple.com/account/subscriptions',
    )
  })

  it("sends Google Play subscribers to Google Play's subscriptions page", () => {
    render(<SupportPage />)

    const link = within(
      screen.getByRole('region', { name: 'Manage or cancel Pro' }),
    ).getByRole('link', { name: /Google Play/ })
    expect(link.getAttribute('href')).toBe(
      'https://play.google.com/store/account/subscriptions',
    )
  })

  it('warns that deleting the account cancels neither store subscription', () => {
    render(<SupportPage />)

    const section = within(
      screen.getByRole('region', { name: 'Delete your account' }),
    )
    expect(section.getByText(/App Store or Google Play/)).toBeTruthy()
  })
})
