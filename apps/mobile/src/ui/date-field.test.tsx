import { calendarDateFromLocalDate } from '@coffee-companion/api/lib/calendar-date'
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { useState } from 'react'
import { clearDate, pickDate, shownDate } from '../test/pick-date'
import {
  DateField,
  datePickerTestId,
  dateTriggerTestId,
  formatCalendarDate,
} from './date-field'
import type { DateTimePickerChangeEvent } from '@react-native-community/datetimepicker'

function RoastDate({
  initial = '',
  disabled = false,
}: {
  initial?: string
  disabled?: boolean
}) {
  const [value, setValue] = useState(initial)
  return (
    <DateField
      label="Roast Date"
      value={value}
      placeholder="Select a date"
      disabled={disabled}
      onChange={setValue}
    />
  )
}

describe('DateField', () => {
  it('picks a date without typing and shows it', async () => {
    await render(<RoastDate />)
    expect(shownDate('Roast Date')).toBe('Select a date')

    await pickDate('Roast Date', '2026-05-03')

    expect(shownDate('Roast Date')).toBe(formatCalendarDate('2026-05-03'))
    expect(screen.queryByTestId(datePickerTestId('Roast Date'))).toBeNull()
  })

  it('shows a saved date and clears it', async () => {
    await render(<RoastDate initial="2026-12-20" />)
    expect(shownDate('Roast Date')).toBe(formatCalendarDate('2026-12-20'))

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

  it('closes an open calendar when the form locks the field for a save, and keeps it closed after', async () => {
    const view = await render(<RoastDate />)
    await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))
    expect(screen.getByTestId(datePickerTestId('Roast Date'))).toBeTruthy()

    await view.rerender(<RoastDate disabled />)
    expect(screen.queryByTestId(datePickerTestId('Roast Date'))).toBeNull()

    await view.rerender(<RoastDate />)
    expect(screen.queryByTestId(datePickerTestId('Roast Date'))).toBeNull()
  })

  it('fills in today when the calendar opens on an empty field', async () => {
    await render(<RoastDate />)

    await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))

    expect(shownDate('Roast Date')).toBe(
      formatCalendarDate(calendarDateFromLocalDate(new Date())),
    )
  })

  it('ignores a date from the Android dialog once the field is locked', async () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    let pick: (event: DateTimePickerChangeEvent, date: Date) => void = () => {}
    const open = jest
      .spyOn(DateTimePickerAndroid, 'open')
      .mockImplementation((options) => {
        pick = options.onValueChange ?? pick
      })
    try {
      const view = await render(<RoastDate />)
      await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))
      await view.rerender(<RoastDate disabled />)

      await act(() => {
        pick(
          { nativeEvent: { timestamp: 0, utcOffset: 0 } },
          new Date(2026, 4, 3),
        )
      })

      expect(shownDate('Roast Date')).toBe('Select a date')
    } finally {
      open.mockRestore()
    }
  })

  it('formats dates in the device locale', () => {
    expect(formatCalendarDate('2026-05-03')).toBe(
      new Date(2026, 4, 3).toLocaleDateString(undefined, {
        dateStyle: 'medium',
      }),
    )
  })
})
