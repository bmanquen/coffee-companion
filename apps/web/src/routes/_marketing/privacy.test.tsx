import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  APPROVED_APPLE_REGION_TEXT,
  normalizePrivacyText,
  recipients,
} from '@/lib/privacy'
import { PrivacyPage } from './privacy'

// jsdom textContent concatenates adjacent blocks without spaces.
function regionPlainText(element: HTMLElement): string {
  const clone = element.cloneNode(true)
  if (!(clone instanceof HTMLElement))
    throw new Error('clone is not an element')
  for (const el of clone.querySelectorAll('*')) {
    el.insertAdjacentText('beforebegin', ' ')
    el.insertAdjacentText('afterend', ' ')
  }
  return normalizePrivacyText(clone.textContent)
}

describe('PrivacyPage', () => {
  it('gives every recipient a section naming it', () => {
    render(<PrivacyPage />)

    for (const { name } of recipients) {
      expect(screen.getByRole('heading', { name, level: 2 })).toBeTruthy()
    }
  })

  it('renders the Apple section as the approved copy', () => {
    render(<PrivacyPage />)
    const region = screen.getByRole('region', { name: 'Apple' })
    expect(regionPlainText(region)).toBe(APPROVED_APPLE_REGION_TEXT)
  })

  it('states what each recipient receives, keeps, and never gets', () => {
    render(<PrivacyPage />)

    for (const recipient of recipients) {
      const section = within(
        screen.getByRole('region', { name: recipient.name }),
      )
      expect(section.getByText(recipient.retention)).toBeTruthy()
      expect(section.getByText(recipient.lawfulBasis)).toBeTruthy()
      for (const item of [...recipient.receives, ...recipient.neverReceives]) {
        expect(section.getByText(item)).toBeTruthy()
      }
    }
  })

  it('says RevenueCat hears from the app once someone is signed in to it', () => {
    render(<PrivacyPage />)

    const section = within(screen.getByRole('region', { name: 'RevenueCat' }))
    expect(
      section.getByText(
        /unless you are signed in to the iPhone or Android app/i,
      ),
    ).toBeTruthy()
    expect(section.queryByText(/open the Account tab/i)).toBeNull()
  })

  it("links out to each recipient's own policy", () => {
    render(<PrivacyPage />)

    for (const recipient of recipients) {
      const link = within(
        screen.getByRole('region', { name: recipient.name }),
      ).getByRole('link', { name: `${recipient.name}'s privacy policy` })
      expect(link.getAttribute('href')).toBe(recipient.policyUrl)
      expect(link.getAttribute('rel')).toContain('noreferrer')
    }
  })

  // The claim that carries the most weight, and the one most easily lost in an
  // edit: a replay exists only because something broke (ADR 0010).
  it('says a replay is masked and only ever follows an error', () => {
    render(<PrivacyPage />)

    const replay = within(
      screen.getByRole('region', { name: 'Session replay' }),
    )
    expect(replay.getByText(/only when the app throws an error/i)).toBeTruthy()
    expect(replay.getByText(/never for an ordinary visit/i)).toBeTruthy()
    expect(replay.getByText(/every piece of text .* is masked/i)).toBeTruthy()
  })

  // ADR 0011: no banner. Strictly necessary writes are the session and the
  // one-shot router reload after a deploy; the monitoring SDKs stay in memory.
  it('says the device holds only strictly necessary writes', () => {
    render(<PrivacyPage />)

    const storage = within(
      screen.getByRole('region', { name: 'Cookies and device storage' }),
    )
    expect(storage.getByText(/sign-in session you asked for/i)).toBeTruthy()
    expect(
      storage.getByText(/fails to load after we ship a new version/i),
    ).toBeTruthy()
    expect(storage.getByText(/posthog and sentry/i)).toBeTruthy()
    expect(storage.getByText(/no consent banner/i)).toBeTruthy()
  })

  // A privacy page may only promise a right the app can actually honour.
  it('describes the account-page path to export and delete', () => {
    render(<PrivacyPage />)

    const own = within(screen.getByRole('region', { name: 'Your own data' }))
    expect(own.getByText(/exported from your account page/i)).toBeTruthy()
    expect(
      own.getByText(/delete the account from that same page/i),
    ).toBeTruthy()
    expect(
      own.getByText(
        /keep your account data for 30 days so you can restore it/i,
      ),
    ).toBeTruthy()
    expect(own.getByText(/unused prepaid time is not refunded/i)).toBeTruthy()
    expect(
      own.getByText(
        /cancels a live Subscription bought on this website immediately/i,
      ),
    ).toBeTruthy()
    expect(
      own.getByText(
        /bought in the App Store or Google Play.*cancel it there/i,
      ),
    ).toBeTruthy()
    expect(
      own.getByText(/no expiry until it is deleted in PostHog/i),
    ).toBeTruthy()
    expect(own.queryByText(/cannot be undone/i)).toBeNull()
    expect(own.queryByText(/deletes the PostHog person/i)).toBeNull()
    expect(own.queryByText(/no button that deletes your account/i)).toBeNull()
    expect(own.queryByText(/write to us/i)).toBeNull()
  })

  it('says the PostHog profile is deleted at the end of the window when that call will run', () => {
    render(<PrivacyPage personDeleteConfigured />)

    const own = within(screen.getByRole('region', { name: 'Your own data' }))
    expect(
      own.getByText(/PostHog profile is deleted when those 30 days end/i),
    ).toBeTruthy()
  })
})
