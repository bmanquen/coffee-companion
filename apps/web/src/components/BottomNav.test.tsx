import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import BottomNav from './BottomNav'
import type { ReactNode } from 'react'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))

describe('BottomNav', () => {
  it('renders the primary tabs with their routes when signed in', () => {
    render(<BottomNav />)

    const tabs: Array<[string, string]> = [
      ['Home', '/dashboard'],
      ['Coffee', '/coffees'],
      ['Brews', '/brews'],
      ['Equipment', '/equipment'],
    ]
    for (const [name, href] of tabs) {
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(href)
    }
  })
})
