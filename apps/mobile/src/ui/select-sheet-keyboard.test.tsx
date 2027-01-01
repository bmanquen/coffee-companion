import { act, fireEvent, screen } from '@testing-library/react-native'
import { Keyboard, Platform, StyleSheet } from 'react-native'

import { renderWithPicker } from '../test/render-picker'
import {
  SelectField,
  selectKeyboardTestId,
  selectTriggerTestId,
} from './fields'

// Jest runs as iOS. This file loads every module as Android instead, so
// KeyboardAvoidingView listens for Android's keyboardDid* events.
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
        'android' in spec
          ? spec.android
          : 'native' in spec
            ? spec.native
            : spec.default,
    },
  }
})

describe('select sheet on Android', () => {
  // Without padding avoidance the keyboard covers the sheet's heading, search
  // field and Add row on Android (#298).
  it('lifts the sheet above the keyboard', async () => {
    // Fails loudly if the mock above stops applying after an RN upgrade.
    expect(Platform.OS).toBe('android')
    const keyboardListeners = jest.spyOn(Keyboard, 'addListener')
    try {
      await renderWithPicker(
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
          handler({
            duration: 0,
            easing: 'keyboard',
            isEventFromThisApp: true,
            startCoordinates: {
              screenX: 0,
              screenY: 800,
              width: 390,
              height: 0,
            },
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
