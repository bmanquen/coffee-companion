import { fireEvent, render, screen } from '@testing-library/react-native'
import { Keyboard } from 'react-native'

import {
  SelectField,
  selectKeyboardTestId,
  selectTriggerTestId,
} from './fields'

function renderSelect(disabled = false) {
  return render(
    <SelectField
      label="Roast level"
      value=""
      options={[{ id: 'medium', name: 'Medium' }]}
      placeholder="Select"
      disabled={disabled}
      onChange={() => {}}
    />,
  )
}

describe('select sheet', () => {
  it('marks the dimmed sheet as modal so VoiceOver reads the sheet, not the screen behind it', async () => {
    await renderSelect()
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId('Roast level')),
    )

    expect(
      screen.getByTestId(selectKeyboardTestId('Roast level')).props
        .accessibilityViewIsModal,
    ).toBe(true)
  })

  it('dismisses the keyboard when it opens, so iOS does not restore it over the form afterwards', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss')
    try {
      await renderSelect()
      await fireEvent.press(
        screen.getByTestId(selectTriggerTestId('Roast level')),
      )
      expect(dismiss).toHaveBeenCalledTimes(1)
    } finally {
      dismiss.mockRestore()
    }
  })

  it('leaves the keyboard alone when the trigger is disabled', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss')
    try {
      await renderSelect(true)
      await fireEvent.press(
        screen.getByTestId(selectTriggerTestId('Roast level')),
      )
      expect(dismiss).not.toHaveBeenCalled()
      expect(
        screen.queryByTestId(selectKeyboardTestId('Roast level')),
      ).toBeNull()
    } finally {
      dismiss.mockRestore()
    }
  })
})
