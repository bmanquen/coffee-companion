import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CoffeeDetails } from './coffee-details'

describe('CoffeeDetails', () => {
  it('renders process, roast level, varieties, dialed-in, and notes', () => {
    render(
      <CoffeeDetails
        process="Washed"
        roastLevel="Light"
        varieties={['Heirloom', 'Bourbon']}
        dialedIn="Yes"
        notes="jammy and bright"
      />,
    )
    expect(screen.getByText('Washed')).toBeTruthy()
    expect(screen.getByText('Light')).toBeTruthy()
    // Varieties are joined into a single line.
    expect(screen.getByText('Heirloom, Bourbon')).toBeTruthy()
    expect(screen.getByText('Yes')).toBeTruthy()
    expect(screen.getByText('jammy and bright')).toBeTruthy()
  })

  it('leaves out missing fields and shows a dimmed placeholder for empty notes', () => {
    render(
      <CoffeeDetails
        process={null}
        roastLevel="Light"
        varieties={[]}
        dialedIn={null}
        notes={null}
      />,
    )
    expect(screen.getByText('Roast level')).toBeTruthy()
    expect(screen.queryByText('Process')).toBeNull()
    expect(screen.queryByText('Varieties')).toBeNull()
    expect(screen.queryByText('Dialed in')).toBeNull()
    expect(screen.queryByText('-')).toBeNull()
    // Empty notes show a dimmed "No notes..." placeholder, not a dash.
    expect(screen.getByText('No notes...')).toBeTruthy()
    const notesValue = screen.getByText('Notes').closest('div')
    expect(notesValue?.textContent).not.toContain('-')
  })
})
