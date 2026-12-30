import { act, fireEvent, render, screen } from '@testing-library/react'
import { format } from 'date-fns'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppForm } from '@/hooks/form'
import type { ReactNode } from 'react'

vi.mock('@/components/ui/popover', async () => {
  const React = await import('react')

  const Ctx = React.createContext<{
    open: boolean
    setOpen: (open: boolean) => void
  } | null>(null)

  function Popover({
    children,
    open: openProp,
    onOpenChange,
  }: {
    children: ReactNode
    open?: boolean
    onOpenChange?: (open: boolean) => void
  }) {
    const [uncontrolled, setUncontrolled] = React.useState(false)
    const isControlled = openProp !== undefined
    const open = isControlled ? openProp : uncontrolled
    const setOpen = (next: boolean) => {
      if (!isControlled) setUncontrolled(next)
      onOpenChange?.(next)
    }
    return React.createElement(
      Ctx.Provider,
      { value: { open, setOpen } },
      children,
    )
  }

  function PopoverTrigger({
    children,
  }: {
    children: ReactNode
    asChild?: boolean
  }) {
    const ctx = React.useContext(Ctx)
    if (!ctx) throw new Error('PopoverTrigger outside Popover')
    return React.createElement(
      'div',
      { onClick: () => ctx.setOpen(!ctx.open) },
      children,
    )
  }

  function PopoverContent({ children }: { children: ReactNode }) {
    const ctx = React.useContext(Ctx)
    if (!ctx?.open) return null
    return React.createElement('div', null, children)
  }

  return { Popover, PopoverTrigger, PopoverContent }
})

const SELECTED_DAY = 15
const SELECTED_DAY_NAME = new RegExp(`${SELECTED_DAY}th`)
const PREVIOUS_MONTH_NAME = /Go to the Previous Month/i
const NEXT_MONTH_NAME = /Go to the Next Month/i

function dayButton(date: Date) {
  const label = format(date, 'PPPP')
  return screen.getByRole('button', {
    name: (name) => name.includes(label),
  })
}

function dateInPreviousMonth(day: number): Date {
  const today = new Date()
  return new Date(today.getFullYear(), today.getMonth() - 1, day)
}

const noRoastDate: { roastDate: string | null } = { roastDate: null }

function Harness({
  latest,
  roastDate = noRoastDate,
}: {
  latest?: Date
  roastDate?: { roastDate: string | null }
}) {
  const form = useAppForm({
    defaultValues: roastDate,
  })
  return (
    <form.AppField name="roastDate">
      {(field) => (
        <>
          <field.DatePicker label="Roast date" latest={latest} />
          <output data-testid="stored-roast-date">
            {JSON.stringify(field.state.value)}
          </output>
        </>
      )}
    </form.AppField>
  )
}

async function openPicker() {
  await act(async () => {
    fireEvent.click(screen.getByLabelText('Roast date'))
  })
}

describe('DatePicker month', () => {
  afterEach(() => vi.useRealTimers())

  it('offers no day after the latest date', async () => {
    const today = new Date()
    const latest = new Date(today.getFullYear(), today.getMonth(), 10)
    const dayAfter = new Date(today.getFullYear(), today.getMonth(), 11)
    render(<Harness latest={latest} />)
    await openPicker()

    expect(dayButton(latest)).toHaveProperty('disabled', false)
    expect(dayButton(dayAfter)).toHaveProperty('disabled', true)
  })

  it('opens on the month of the latest date when none is picked', async () => {
    const today = new Date()
    const latest = new Date(today.getFullYear(), today.getMonth() - 3, 10)
    render(<Harness latest={latest} />)
    await openPicker()

    expect(dayButton(latest)).toHaveProperty('disabled', false)
  })

  it('opens on the latest month when the saved date is past it', async () => {
    const latest = new Date(2026, 5, 10)
    render(<Harness latest={latest} roastDate={{ roastDate: '2036-06-15' }} />)
    await openPicker()

    expect(dayButton(latest)).toHaveProperty('disabled', false)
  })

  it('offers no day after today by default', async () => {
    const today = new Date()
    const tomorrow = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + 1,
    )
    render(<Harness />)
    await openPicker()
    expect(dayButton(today)).toHaveProperty('disabled', false)
    if (tomorrow.getMonth() !== today.getMonth()) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: NEXT_MONTH_NAME }))
      })
    }

    expect(dayButton(tomorrow)).toHaveProperty('disabled', true)
  })

  it('keeps a date from another month when that day is tapped again', async () => {
    const otherMonthDate = dateInPreviousMonth(SELECTED_DAY)
    const expectedStored = `"${otherMonthDate.getFullYear()}-${String(otherMonthDate.getMonth() + 1).padStart(2, '0')}-${String(SELECTED_DAY).padStart(2, '0')}"`
    const expectedMonth = otherMonthDate.toLocaleString('en-US', {
      month: 'long',
    })
    const expectedYear = String(otherMonthDate.getFullYear())

    render(<Harness />)
    await openPicker()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: PREVIOUS_MONTH_NAME }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: SELECTED_DAY_NAME }))
    })

    expect(screen.getByTestId('stored-roast-date').textContent).toBe(
      expectedStored,
    )
    expect(screen.getByLabelText('Roast date').textContent).toContain(
      expectedMonth,
    )
    expect(screen.getByLabelText('Roast date').textContent).toContain(
      expectedYear,
    )

    await openPicker()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: SELECTED_DAY_NAME }))
    })

    expect(screen.getByTestId('stored-roast-date').textContent).toBe(
      expectedStored,
    )
    expect(screen.getByLabelText('Roast date').textContent).toContain(
      expectedMonth,
    )
    expect(screen.getByLabelText('Roast date').textContent).toContain(
      expectedYear,
    )
  })

  it('keeps an open calendar clickable when the form re-renders', async () => {
    vi.useFakeTimers({ now: new Date(2027, 0, 5, 12), toFake: ['Date'] })
    const today = new Date()
    const { rerender } = render(<Harness />)
    await openPicker()
    const day = dayButton(today)

    // An async prefill landing while the calendar is open re-renders it.
    rerender(<Harness />)
    await act(async () => {
      fireEvent.click(day)
    })

    expect(screen.getByTestId('stored-roast-date').textContent).toBe(
      '"2027-01-05"',
    )
  })
})
