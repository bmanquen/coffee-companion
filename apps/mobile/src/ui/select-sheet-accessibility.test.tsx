import { fireEvent, render, screen } from '@testing-library/react-native'

import {
  SelectField,
  selectKeyboardTestId,
  selectTriggerTestId,
} from './fields'

describe('select sheet accessibility', () => {
  it('marks the dimmed sheet as modal so VoiceOver reads the sheet, not the screen behind it', async () => {
    await render(
      <SelectField
        label="Roast level"
        value=""
        options={[{ id: 'medium', name: 'Medium' }]}
        placeholder="Select"
        onChange={() => {}}
      />,
    )
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId('Roast level')),
    )

    expect(
      screen.getByTestId(selectKeyboardTestId('Roast level')).props
        .accessibilityViewIsModal,
    ).toBe(true)
  })
})
