import { act, fireEvent, screen, within } from '@testing-library/react-native'
import { Stack, router } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { useState } from 'react'
import { Dimensions, Keyboard, StyleSheet, Text } from 'react-native'

import { gearOption } from '../espresso/devices'
import { pressedStyle } from '../test/press'
import { dismissPicker, renderWithPicker } from '../test/render-picker'
import {
  PickerSheet,
  SelectField,
  pickerInitialDetent,
  selectAddTestId,
  selectKeyboardTestId,
  selectOptionTestId,
  selectSearchTestId,
  selectSheetTestId,
  selectTriggerTestId,
  selectValueTestId,
} from './fields'
import { closePicker, openPicker } from './picker-session'
import { theme } from './theme'

function renderSelect(disabled = false) {
  return renderWithPicker(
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

const ROAST_LEVELS = [
  { id: 'medium', name: 'Medium' },
  { id: 'light', name: 'Light' },
]

function RoastLevel() {
  const [value, setValue] = useState('medium')
  return (
    <SelectField
      label="Roast level"
      value={value}
      options={ROAST_LEVELS}
      placeholder="Select"
      onChange={setValue}
      onAdd={() => Promise.resolve('new')}
    />
  )
}

async function pressedBackground(testID: string) {
  return (await pressedStyle(testID)).backgroundColor
}

const textColor = (text: string) =>
  StyleSheet.flatten(screen.getByText(text).props.style).color

function renderLinkedForms(
  onChange: (id: string) => void,
  onAdd?: (name: string) => Promise<string>,
) {
  const field = (label: string) =>
    function LinkedField() {
      return (
        <SelectField
          label={label}
          value=""
          options={[{ id: label, name: `${label} option` }]}
          placeholder="Select"
          onChange={onChange}
          onAdd={onAdd}
        />
      )
    }
  return renderRouter(
    {
      _layout: () => <Stack />,
      index: field('Process'),
      other: field('Country'),
      picker: PickerSheet,
    },
    { initialUrl: '/' },
  )
}

describe('select sheet', () => {
  it('closes after a pick and shows the pick in the field', async () => {
    await renderWithPicker(<RoastLevel />)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId('Roast level')),
    )
    expect(screen.getByTestId(selectSheetTestId('Roast level'))).toBeTruthy()

    await fireEvent.press(screen.getByTestId(selectOptionTestId('light')))

    expect(screen.queryByTestId(selectSheetTestId('Roast level'))).toBeNull()
    expect(
      screen.getByTestId(selectValueTestId('Roast level')).props.children,
    ).toBe('Light')
  })

  it('keeps the value when the sheet is dismissed without a pick', async () => {
    await renderWithPicker(<RoastLevel />)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId('Roast level')),
    )
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId('Roast level')),
      'Lig',
    )

    await dismissPicker()

    expect(screen.queryByTestId(selectSheetTestId('Roast level'))).toBeNull()
    expect(
      screen.getByTestId(selectValueTestId('Roast level')).props.children,
    ).toBe('Medium')
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId('Roast level')),
    )
    expect(
      screen.getByTestId(selectSearchTestId('Roast level')).props.value,
    ).toBe('')
  })

  it('drops an Add that finishes while the sheet is dragged closed, and adds again if the drag is cancelled', async () => {
    let finish: (id: string) => void = () => {}
    const onChange = jest.fn()
    await renderWithPicker(
      <SelectField
        label="Roaster"
        value=""
        options={[]}
        placeholder="Select"
        onChange={onChange}
        onAdd={() =>
          new Promise<string>((resolve) => {
            finish = resolve
          })
        }
      />,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Roaster')))
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId('Roaster')),
      'Sey',
    )
    await fireEvent.press(screen.getByTestId(selectAddTestId('Roaster')))
    const sheet = screen.getByTestId(selectSheetTestId('Roaster'))

    await fireEvent(sheet, 'willDisappear')
    await act(async () => {
      finish('sey')
    })

    expect(onChange).not.toHaveBeenCalled()
    await fireEvent(sheet, 'gestureCancel')
    expect(
      screen.getByTestId(selectAddTestId('Roaster')).props.accessibilityState,
    ).toMatchObject({ busy: false })
    await fireEvent.press(screen.getByTestId(selectAddTestId('Roaster')))
    await act(async () => {
      finish('sey')
    })
    expect(onChange).toHaveBeenCalledWith('sey')
  })

  it('ignores an Add pressed after the sheet starts closing', async () => {
    const onAdd = jest.fn(() => Promise.resolve('se'))
    const onChange = jest.fn()
    await renderWithPicker(
      <SelectField
        label="Roaster"
        value=""
        options={[{ id: 'sey', name: 'Sey' }]}
        placeholder="Select"
        onChange={onChange}
        onAdd={onAdd}
      />,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Roaster')))
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId('Roaster')),
      'Se',
    )
    const add = screen.getByTestId(selectAddTestId('Roaster'))

    await fireEvent(
      screen.getByTestId(selectSheetTestId('Roaster')),
      'willDisappear',
    )
    await fireEvent.press(add)

    expect(onAdd).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps one Add running through a cancelled drag and selects what it adds', async () => {
    let finish: (id: string) => void = () => {}
    const onAdd = jest.fn(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve
        }),
    )
    const onChange = jest.fn()
    await renderWithPicker(
      <SelectField
        label="Roaster"
        value=""
        options={[]}
        placeholder="Select"
        onChange={onChange}
        onAdd={onAdd}
      />,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Roaster')))
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId('Roaster')),
      'Sey',
    )
    await fireEvent.press(screen.getByTestId(selectAddTestId('Roaster')))
    const sheet = screen.getByTestId(selectSheetTestId('Roaster'))

    await fireEvent(sheet, 'willDisappear')
    await fireEvent(sheet, 'gestureCancel')
    await fireEvent.press(screen.getByTestId(selectAddTestId('Roaster')))
    await act(async () => {
      finish('sey')
    })

    expect(onAdd).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('sey')
  })

  it('opens one sheet when the field is tapped twice quickly', async () => {
    await renderWithPicker(<RoastLevel />)
    const trigger = screen.getByTestId(selectTriggerTestId('Roast level'))

    await fireEvent.press(trigger)
    await fireEvent.press(trigger)

    expect(screen.getByTestId(selectSheetTestId('Roast level'))).toBeTruthy()
    await dismissPicker()
    expect(screen.queryByTestId(selectSheetTestId('Roast level'))).toBeNull()
    expect(screen).toHavePathname('/')
  })

  it('opens one sheet when two fields are tapped before the first opens', async () => {
    await renderWithPicker(
      <>
        <RoastLevel />
        <SelectField
          label="Process"
          value=""
          options={[{ id: 'washed', name: 'Washed' }]}
          placeholder="Select"
          onChange={() => {}}
        />
      </>,
    )
    const roastLevel = screen.getByTestId(selectTriggerTestId('Roast level'))
    const process = screen.getByTestId(selectTriggerTestId('Process'))

    await act(async () => {
      await fireEvent.press(roastLevel)
      await fireEvent.press(process)
    })

    expect(screen.getByTestId(selectSheetTestId('Roast level'))).toBeTruthy()
    expect(screen.queryByTestId(selectSheetTestId('Process'))).toBeNull()
    await dismissPicker()
    expect(screen).toHavePathname('/')
  })

  it('goes back once when the field leaves the form while its sheet is open', async () => {
    const view = await renderWithPicker(<RoastLevel />)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId('Roast level')),
    )

    await view.rerender(<Text testID="replacement">Gone</Text>)

    expect(screen.queryByTestId(selectSheetTestId('Roast level'))).toBeNull()
    expect(screen.getByTestId('replacement')).toBeTruthy()
    expect(screen).toHavePathname('/')
  })

  it('goes back after a cancelled drag when the field left the form mid-drag', async () => {
    const view = await renderWithPicker(<RoastLevel />)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId('Roast level')),
    )
    let container = screen.getByTestId(selectSheetTestId('Roast level')).parent
    while (container && !container.props.onGestureCancel) {
      container = container.parent
    }
    if (!container) throw new Error('No sheet screen')

    await fireEvent(container, 'willDisappear')
    await view.rerender(<Text testID="replacement">Gone</Text>)
    await fireEvent(container, 'gestureCancel')

    expect(screen.getByTestId('replacement')).toBeTruthy()
    expect(screen).toHavePathname('/')
  })

  it('keeps a closing sheet from taking over the next picker opened', async () => {
    await renderWithPicker(<RoastLevel />)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId('Roast level')),
    )

    let key = 0
    await act(() => {
      key = openPicker({
        label: 'Process',
        value: '',
        options: [{ id: 'washed', name: 'Washed' }],
        onChange: () => {},
      })
    })

    expect(screen.queryByTestId(selectSheetTestId('Process'))).toBeNull()
    expect(screen.queryByTestId(selectOptionTestId('washed'))).toBeNull()
    closePicker(key)
  })

  it('reads the brand on gear that shares a name', async () => {
    await renderWithPicker(
      <SelectField
        label="Grinder"
        value=""
        options={[
          gearOption({ id: 'a', name: 'Model X', brand: 'Niche' }),
          gearOption({ id: 'b', name: 'Model X', brand: 'Comandante' }),
        ]}
        placeholder="Select"
        onChange={() => {}}
      />,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Grinder')))

    expect(
      screen.getByRole('button', { name: 'Model X · Niche' }).props.testID,
    ).toBe(selectOptionTestId('a'))
    expect(
      screen.getByRole('button', { name: 'Model X · Comandante' }).props.testID,
    ).toBe(selectOptionTestId('b'))
  })

  it('shows the accent color on the field, options and Add row while pressed', async () => {
    await renderWithPicker(<RoastLevel />)
    expect(await pressedBackground(selectTriggerTestId('Roast level'))).toBe(
      theme.colors.accent,
    )
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId('Roast level')),
    )
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId('Roast level')),
      'Nordic',
    )
    expect(await pressedBackground(selectAddTestId('Roast level'))).toBe(
      theme.colors.accent,
    )
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId('Roast level')),
      '',
    )
    expect(await pressedBackground(selectOptionTestId('light'))).toBe(
      theme.colors.accent,
    )
  })

  it('keeps muted labels readable while pressed', async () => {
    await renderSelect()
    await pressedStyle(selectTriggerTestId('Roast level'))
    expect(textColor('Select')).toBe(theme.colors.foreground)

    await renderWithPicker(<RoastLevel />)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId('Roast level')),
    )
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId('Roast level')),
      'Nordic',
    )
    await pressedStyle(selectAddTestId('Roast level'))
    expect(textColor('Add "Nordic"')).toBe(theme.colors.foreground)
  })

  it('shows a press on the option that is already selected', async () => {
    await renderWithPicker(<RoastLevel />)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId('Roast level')),
    )
    const idle = StyleSheet.flatten(
      screen.getByTestId(selectOptionTestId('medium')).props.style,
    )

    expect(idle.backgroundColor).toBe(theme.colors.accent)
    expect(
      (await pressedStyle(selectOptionTestId('medium'))).backgroundColor,
    ).toBe(theme.colors.popover)
    expect(textColor('Medium')).toBe(theme.colors.foreground)
  })

  it('shows the brand of the selected gear at full contrast', async () => {
    await renderWithPicker(
      <SelectField
        label="Grinder"
        value="a"
        options={[gearOption({ id: 'a', name: 'Model X', brand: 'Niche' })]}
        placeholder="Select"
        onChange={() => {}}
      />,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Grinder')))

    expect(textColor('Niche')).toBe(theme.colors.foreground)
  })

  it('opens a picker on a form linked to while another picker is open, and closes the first sheet on the way back', async () => {
    await renderLinkedForms(() => {})
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Process')))

    await act(() => {
      router.push('/other')
    })
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Country')))

    expect(screen.getByTestId(selectSheetTestId('Country'))).toBeTruthy()
    await dismissPicker()
    expect(screen).toHavePathname('/other')
    await dismissPicker()
    expect(screen).toHavePathname('/')
    expect(screen.getByTestId(selectTriggerTestId('Process'))).toBeTruthy()
  })

  it('drops an Add that finishes after a link covers the sheet', async () => {
    let finish: (id: string) => void = () => {}
    const onChange = jest.fn()
    await renderLinkedForms(
      onChange,
      () =>
        new Promise<string>((resolve) => {
          finish = resolve
        }),
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Process')))
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId('Process')),
      'Honey',
    )
    await fireEvent.press(screen.getByTestId(selectAddTestId('Process')))

    await act(() => {
      router.push('/other')
    })
    await act(async () => {
      finish('honey')
    })

    expect(onChange).not.toHaveBeenCalled()
    expect(screen).toHavePathname('/other')
  })

  it('clamps a long option to two lines and still reads all of it', async () => {
    const name = `${'Ethiopia Guji Hambela Washed Heirloom '.repeat(3)}· Sey`
    await renderWithPicker(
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
    await renderWithPicker(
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
    await renderWithPicker(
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

  it('opens the sheet full height at accessibility text sizes', async () => {
    expect(pickerInitialDetent(1)).toBe(0)
    expect(pickerInitialDetent(2.5)).toBe(1)
    const window = Dimensions.get('window')
    try {
      await act(() => Dimensions.set({ window: { ...window, fontScale: 2.5 } }))
      await renderSelect()
      await fireEvent.press(
        screen.getByTestId(selectTriggerTestId('Roast level')),
      )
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
    await renderWithPicker(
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
    await renderWithPicker(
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
