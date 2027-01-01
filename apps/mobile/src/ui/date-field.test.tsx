import { calendarDateFromLocalDate } from '@coffee-companion/api/lib/calendar-date'
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { useState } from 'react'
import { clearDate, pickDate, shownDate } from '../test/pick-date'
import {
  DateField,
  dateDoneTestId,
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

  it('keeps the iOS calendar open and saves nothing until Done, since a month or year wheel turn is also a change', async () => {
    await render(<RoastDate />)
    await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))
    const picker = screen.getByTestId(datePickerTestId('Roast Date'))

    await fireEvent(picker, 'change', {
      nativeEvent: {
        timestamp: new Date(2026, 0, 1).getTime(),
        utcOffset: 0,
      },
    })

    expect(shownDate('Roast Date')).toBe('Select a date')
    expect(screen.getByTestId(datePickerTestId('Roast Date'))).toBeTruthy()

    await fireEvent.press(screen.getByTestId(dateDoneTestId('Roast Date')))

    expect(shownDate('Roast Date')).toBe(formatCalendarDate('2026-01-01'))
    expect(screen.queryByTestId(datePickerTestId('Roast Date'))).toBeNull()
  })

  it('drops an unsaved calendar selection when the form changes the date, as when another coffee is chosen', async () => {
    const onChange = jest.fn()
    const field = (value: string) => (
      <DateField
        label="Roast Date"
        value={value}
        placeholder="Select a date"
        onChange={onChange}
      />
    )
    const view = await render(field(''))
    await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))
    await fireEvent(
      screen.getByTestId(datePickerTestId('Roast Date')),
      'change',
      {
        nativeEvent: {
          timestamp: new Date(2026, 0, 1).getTime(),
          utcOffset: 0,
        },
      },
    )

    await view.rerender(field('2026-03-03'))

    expect(screen.queryByTestId(datePickerTestId('Roast Date'))).toBeNull()
    expect(shownDate('Roast Date')).toBe(formatCalendarDate('2026-03-03'))
    await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))
    await fireEvent.press(screen.getByTestId(dateDoneTestId('Roast Date')))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('2026-03-03')
  })

  it('records the new day when Done is tapped on a calendar left open past midnight', async () => {
    jest.useFakeTimers({ now: new Date(2026, 4, 3, 23, 59) })
    try {
      await render(<RoastDate />)
      await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))

      jest.setSystemTime(new Date(2026, 4, 4, 0, 1))
      await fireEvent.press(screen.getByTestId(dateDoneTestId('Roast Date')))

      expect(shownDate('Roast Date')).toBe(formatCalendarDate('2026-05-04'))
    } finally {
      jest.useRealTimers()
    }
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

  it('keeps the calendar cap steady while the form re-renders during the day', async () => {
    jest.useFakeTimers({ now: new Date(2026, 4, 3, 9, 0) })
    try {
      const view = await render(<RoastDate />)
      await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))
      const first = screen.getByTestId(datePickerTestId('Roast Date')).props
        .maximumDate

      jest.setSystemTime(new Date(2026, 4, 3, 9, 5))
      await view.rerender(<RoastDate />)

      expect(
        screen.getByTestId(datePickerTestId('Roast Date')).props.maximumDate,
      ).toEqual(first)
    } finally {
      jest.useRealTimers()
    }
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

  it('leaves the date empty when the calendar is opened and closed without a pick', async () => {
    await render(<RoastDate />)
    const trigger = screen.getByTestId(dateTriggerTestId('Roast Date'))

    await fireEvent.press(trigger)
    await fireEvent.press(trigger)

    expect(shownDate('Roast Date')).toBe('Select a date')
  })

  it('records the day the calendar shows when Done is tapped, so today can be chosen', async () => {
    await render(<RoastDate />)
    await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))

    await fireEvent.press(screen.getByTestId(dateDoneTestId('Roast Date')))

    expect(shownDate('Roast Date')).toBe(
      formatCalendarDate(calendarDateFromLocalDate(new Date())),
    )
    expect(screen.queryByTestId(datePickerTestId('Roast Date'))).toBeNull()
  })

  it('starts a saved date that is after today at today, so Done records today', async () => {
    const now = new Date()
    const tomorrow = calendarDateFromLocalDate(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12),
    )
    await render(<RoastDate initial={tomorrow} />)
    await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))

    await fireEvent.press(screen.getByTestId(dateDoneTestId('Roast Date')))

    expect(shownDate('Roast Date')).toBe(
      formatCalendarDate(calendarDateFromLocalDate(new Date())),
    )
  })

  it('opens the Android dialog at today for a saved date after today', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android')
    const open = jest
      .spyOn(DateTimePickerAndroid, 'open')
      .mockImplementation(() => {})
    const now = new Date()
    const tomorrow = calendarDateFromLocalDate(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12),
    )
    try {
      await render(<RoastDate initial={tomorrow} />)
      await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))

      const [{ value: initial }] = open.mock.calls[0]
      expect(initial.getHours()).toBe(12)
      expect(calendarDateFromLocalDate(initial)).toBe(
        calendarDateFromLocalDate(new Date()),
      )
    } finally {
      open.mockRestore()
      platform.restore()
    }
  })

  it('takes a date from the Android dialog, and ignores one once the field is locked', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android')
    const picks: Array<(event: DateTimePickerChangeEvent, date: Date) => void> =
      []
    const open = jest
      .spyOn(DateTimePickerAndroid, 'open')
      .mockImplementation(({ onValueChange }) => {
        if (onValueChange) picks.push(onValueChange)
      })
    const event = { nativeEvent: { timestamp: 0, utcOffset: 0 } }
    try {
      const view = await render(<RoastDate />)
      await fireEvent.press(screen.getByTestId(dateTriggerTestId('Roast Date')))
      expect(open).toHaveBeenCalledTimes(1)
      expect(picks).toHaveLength(1)
      const [{ value: initial, maximumDate }] = open.mock.calls[0]
      expect(initial.getHours()).toBe(12)
      expect(calendarDateFromLocalDate(initial)).toBe(
        calendarDateFromLocalDate(new Date()),
      )
      expect(
        maximumDate ? calendarDateFromLocalDate(maximumDate) : undefined,
      ).toBe(calendarDateFromLocalDate(new Date()))

      await act(() => {
        for (const pick of picks) pick(event, new Date(2026, 4, 3))
      })
      expect(shownDate('Roast Date')).toBe(formatCalendarDate('2026-05-03'))

      await view.rerender(<RoastDate disabled />)
      await act(() => {
        for (const pick of picks) pick(event, new Date(2026, 4, 9))
      })

      expect(shownDate('Roast Date')).toBe(formatCalendarDate('2026-05-03'))
    } finally {
      open.mockRestore()
      platform.restore()
    }
  })

  it('formats dates in the device locale', () => {
    expect(formatCalendarDate('2026-05-03')).toBe(
      new Date(2026, 4, 3).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    )
  })
})
