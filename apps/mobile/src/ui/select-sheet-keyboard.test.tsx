import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Keyboard, StyleSheet } from 'react-native'

import {
  SelectField,
  selectKeyboardTestId,
  selectTriggerTestId,
} from './fields'

// Jest runs as iOS. This file loads every module as Android instead, as a
// device does, so behavior picked when fields.tsx loads is Android's.
jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const ios = jest.requireActual(
    'react-native/Libraries/Utilities/Platform',
  ).default
  return {
    __esModule: true,
    default: {
      ...ios,
      OS: 'android',
      select: (spec: Record<string, unknown>) =>
        'android' in spec ? spec.android : spec.default,
    },
  }
})

describe('select sheet on Android', () => {
  // An Android Modal does not resize for the keyboard, so without padding the
  // keyboard covers the heading, the search field and the Add row (#298).
  it('lifts the sheet above the keyboard', async () => {
    const keyboardListeners = jest.spyOn(Keyboard, 'addListener')
    try {
      await render(
        <SelectField
          label="Roaster"
          value=""
          options={[{ id: 'sey', name: 'Sey' }]}
          placeholder="Select"
          onChange={() => {}}
        />,
      )
      await fireEvent.press(screen.getByTestId(selectTriggerTestId('Roaster')))
      const sheetId = selectKeyboardTestId('Roaster')

      // Lay the sheet out over an 800pt screen, then raise a 300pt keyboard
      // the way Android reports it: once, after it has shown.
      await fireEvent(screen.getByTestId(sheetId), 'layout', {
        persist: () => {},
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } },
      })
      await act(async () => {
        for (const [event, handler] of keyboardListeners.mock.calls) {
          if (event !== 'keyboardDidShow') continue
          ;(handler as (e: unknown) => void)({
            duration: 0,
            endCoordinates: {
              screenX: 0,
              screenY: 500,
              width: 390,
              height: 300,
            },
          })
        }
        await Promise.resolve()
      })

      expect(
        StyleSheet.flatten(screen.getByTestId(sheetId).props.style)
          .paddingBottom,
      ).toBe(300)
    } finally {
      keyboardListeners.mockRestore()
    }
  })
})
