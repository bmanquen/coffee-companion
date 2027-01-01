import { fireEvent, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

export async function pressedStyle(testID: string) {
  await fireEvent(screen.getByTestId(testID), 'responderGrant', {
    persist: () => {},
    currentTarget: { measure: () => {} },
    nativeEvent: {
      touches: [],
      changedTouches: [],
      identifier: 1,
      locationX: 0,
      locationY: 0,
      pageX: 0,
      pageY: 0,
      timestamp: Date.now(),
    },
  })
  return StyleSheet.flatten(screen.getByTestId(testID).props.style)
}
