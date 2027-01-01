import { localDateFromCalendarDate } from '@coffee-companion/api/lib/calendar-date'
import { fireEvent, screen, within } from '@testing-library/react-native'
import {
  dateClearTestId,
  dateDoneTestId,
  datePickerTestId,
  dateTriggerTestId,
} from '../ui/date-field'

export async function pickDate(label: string, value: string) {
  await fireEvent.press(screen.getByTestId(dateTriggerTestId(label)))
  await fireEvent(screen.getByTestId(datePickerTestId(label)), 'change', {
    nativeEvent: {
      timestamp: localDateFromCalendarDate(value).getTime(),
      utcOffset: 0,
    },
  })
  await fireEvent.press(screen.getByTestId(dateDoneTestId(label)))
}

export async function clearDate(label: string) {
  await fireEvent.press(screen.getByTestId(dateClearTestId(label)))
}

export function shownDate(label: string) {
  return within(screen.getByTestId(dateTriggerTestId(label))).getByText(/.+/)
    .props.children
}
