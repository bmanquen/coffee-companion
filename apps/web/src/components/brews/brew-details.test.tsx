import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrewDetails, renderBrewDetails } from './brew-details'

const grinder = { name: 'Ode', brand: 'Fellow' }
const device = { name: 'V60', brand: 'Hario' }

describe('BrewDetails', () => {
  it('renders grinder, device, the extra slot, and notes', () => {
    render(
      <BrewDetails
        grinder={grinder}
        device={device}
        extra={{ label: 'Water temp', value: '94°C' }}
        notes="bright and clean"
      />,
    )
    expect(screen.getByText('Ode')).toBeTruthy()
    expect(screen.getByText('Fellow')).toBeTruthy()
    expect(screen.getByText('V60')).toBeTruthy()
    expect(screen.getByText('Hario')).toBeTruthy()
    expect(screen.getByText(/Water temp/)).toBeTruthy()
    expect(screen.getByText('94°C')).toBeTruthy()
    expect(screen.getByText('bright and clean')).toBeTruthy()
  })

  it('omits the extra slot and shows a dimmed placeholder for empty notes', () => {
    render(<BrewDetails grinder={grinder} device={device} notes={null} />)
    expect(screen.queryByText(/Water temp/)).toBeNull()
    expect(screen.queryByText(/Environment/)).toBeNull()
    // Empty notes show a dimmed "No notes..." placeholder, not a dash.
    expect(screen.getByText('No notes...')).toBeTruthy()
    const notesValue = screen.getByText('Notes').closest('div')
    expect(notesValue?.textContent).not.toContain('-')
  })

  describe('notes longer than four lines', () => {
    afterEach(() => {
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    })

    it('offers Show more, which reveals the rest', () => {
      vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(
        200,
      )
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(80)
      const onCardClick = vi.fn()
      render(
        <div onClick={onCardClick}>
          <BrewDetails grinder={grinder} device={device} notes="long notes" />
        </div>,
      )
      const notes = screen.getByText('long notes')
      expect(notes.className).toContain('line-clamp-4')

      const showMore = screen.getByRole('button', { name: 'Show more' })
      showMore.focus()
      fireEvent.click(showMore)

      expect(document.activeElement).toBe(notes)
      expect(notes.className).not.toContain('line-clamp-4')
      expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
      expect(onCardClick).not.toHaveBeenCalled()
    })

    it('offers Show more once the notes outgrow four lines after rendering', () => {
      const scrollHeight = vi
        .spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
        .mockReturnValue(80)
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(80)
      const resizes: Array<() => void> = []
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            resizes.push(callback)
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        },
      )
      render(
        <BrewDetails grinder={grinder} device={device} notes="growing notes" />,
      )
      expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()

      scrollHeight.mockReturnValue(120)
      act(() => resizes.forEach((resize) => resize()))

      expect(screen.getByRole('button', { name: 'Show more' })).toBeTruthy()
    })

    it('offers nothing when the notes fit', () => {
      vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(80)
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(80)
      render(
        <BrewDetails grinder={grinder} device={device} notes="short notes" />,
      )
      expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
    })
  })
})

describe('renderBrewDetails', () => {
  const brew = {
    grinder,
    brewingDevice: device,
    roastDate: null,
    brewedOn: '2026-05-01',
    notes: 'bright and clean',
    sealed: false,
  }

  it('shows a readable brew whose grinder is hidden, not the Sealed notice', () => {
    render(renderBrewDetails({ ...brew, grinder: null }))
    expect(screen.getByText('V60')).toBeTruthy()
    expect(screen.getByText('bright and clean')).toBeTruthy()
    expect(screen.queryByRole('note')).toBeNull()
  })
})
