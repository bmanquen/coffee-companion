import { calendarDateFromLocalDate } from '@coffee-companion/api/lib/calendar-date'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { useState } from 'react'
import { clearDate, pickDate, shownDate } from '../test/pick-date'
import { DateField, datePickerTestId, dateTriggerTestId } from './date-field'

function RoastDate({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial)
  return (
    <DateField
      label="Roast Date"
      value={value}
      placeholder="Select a date"
      onChange={setValue}
    />
  )
}

describe('DateField', () => {
  it('picks a date without typing and shows it', async () => {
    await render(<RoastDate />)
    expect(shownDate('Roast Date')).toBe('Select a date')

    await pickDate('Roast Date', '2026-05-03')

    expect(shownDate('Roast Date')).toBe('May 3, 2026')
    expect(screen.queryByTestId(datePickerTestId('Roast Date'))).toBeNull()
  })

  it('shows a saved date and clears it', async () => {
    await render(<RoastDate initial="2026-12-20" />)
    expect(shownDate('Roast Date')).toBe('Dec 20, 2026')

    await clearDate('Roast Date')

    expect(shownDate('Roast Date')).toBe('Select a date')
  })

  it('offers no day after today', async () => {
    await render(<RoastDate />)
    await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))

    const picker = screen.getByTestId(datePickerTestId('Roast Date'))
    expect(calendarDateFromLocalDate(new Date(picker.props.maximumDate))).toBe(
      calendarDateFromLocalDate(new Date()),
    )
  })
})
