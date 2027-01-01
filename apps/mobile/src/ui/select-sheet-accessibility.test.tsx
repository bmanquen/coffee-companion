import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native'
import { Dimensions, Keyboard, StyleSheet } from 'react-native'

import {
  SelectField,
  selectKeyboardTestId,
  selectSearchTestId,
  selectSheetTestId,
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
  it('clamps a long option to two lines and still reads all of it', async () => {
    const name = `${'Ethiopia Guji Hambela Washed Heirloom '.repeat(3)}· Sey`
    await render(
      <SelectField
        label="Coffee"
        value=""
        options={[{ id: 'guji', name }]}
        placeholder="Select"
        onChange={() => {}}
      />,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Coffee')))

    expect(screen.getByText(name).props.numberOfLines).toBe(2)
    expect(screen.getByRole('button', { name })).toBeTruthy()
  })

  it('clamps the Add row for a long typed name to two lines', async () => {
    const typed = 'Sey Coffee Roasters of East Williamsburg Brooklyn '
      .repeat(2)
      .trim()
    await render(
      <SelectField
        label="Roaster"
        value=""
        options={[]}
        placeholder="Select"
        onChange={() => {}}
        onAdd={() => Promise.resolve('new')}
      />,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Roaster')))
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId('Roaster')),
      typed,
    )

    expect(screen.getByText(`Add "${typed}"`).props.numberOfLines).toBe(2)
  })

  it('keeps the roaster in view when two long options share a name', async () => {
    const name = 'Ethiopia Guji Hambela Washed Heirloom '.repeat(3).trim()
    await render(
      <SelectField
        label="Coffee"
        value=""
        options={['Sey', 'Heart'].map((roaster) => ({
          id: roaster,
          name,
          label: `${name} · ${roaster}`,
          detail: roaster,
        }))}
        placeholder="Select"
        onChange={() => {}}
      />,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Coffee')))

    for (const roaster of ['Sey', 'Heart']) {
      const option = screen.getByRole('button', {
        name: `${name} · ${roaster}`,
      })
      expect(within(option).getByText(name).props.numberOfLines).toBe(2)
      expect(within(option).getByText(roaster).props.numberOfLines).toBe(1)
    }
  })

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

  it('gives the options more of the screen at accessibility text sizes', async () => {
    const window = Dimensions.get('window')
    const sheetHeight = () =>
      StyleSheet.flatten(
        screen.getByTestId(selectSheetTestId('Roast level')).props.style,
      ).maxHeight
    try {
      await act(() => Dimensions.set({ window: { ...window, fontScale: 1 } }))
      const shown = await renderSelect()
      await fireEvent.press(
        screen.getByTestId(selectTriggerTestId('Roast level')),
      )
      expect(sheetHeight()).toBe('70%')
      await shown.unmount()

      await act(() => Dimensions.set({ window: { ...window, fontScale: 2.5 } }))
      await renderSelect()
      await fireEvent.press(
        screen.getByTestId(selectTriggerTestId('Roast level')),
      )
      expect(sheetHeight()).toBe('90%')
      expect(screen.getByText('Medium').props.maxFontSizeMultiplier).toBe(2.4)
      expect(
        screen.getByRole('header', { name: 'Roast level' }).props
          .maxFontSizeMultiplier,
      ).toBe(1.6)
      expect(
        screen.getByTestId(selectSearchTestId('Roast level')).props
          .maxFontSizeMultiplier,
      ).toBe(2.4)
      await fireEvent.changeText(
        screen.getByTestId(selectSearchTestId('Roast level')),
        'Nordic',
      )
      expect(
        screen.getByText('No results found.').props.maxFontSizeMultiplier,
      ).toBe(2.4)
    } finally {
      await act(() => Dimensions.set({ window }))
    }
  })

  it('caps the empty picker action like the options', async () => {
    await render(
      <SelectField
        label="Coffee"
        value=""
        options={[]}
        placeholder="Select"
        emptyAction={{ label: 'Add a coffee', onPress: () => {} }}
        onChange={() => {}}
      />,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Coffee')))

    expect(screen.getByText('Add a coffee').props.maxFontSizeMultiplier).toBe(
      2.4,
    )
  })

  it('caps the Add row for typed text like the options', async () => {
    await render(
      <SelectField
        label="Roaster"
        value=""
        options={[]}
        placeholder="Select"
        onAdd={() => Promise.resolve('new-sey')}
        onChange={() => {}}
      />,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Roaster')))
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId('Roaster')),
      'Sey',
    )

    expect(screen.getByText('Add "Sey"').props.maxFontSizeMultiplier).toBe(2.4)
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
