import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Dimensions, Platform, StyleSheet } from 'react-native'
import { symbolBox } from '../test/symbol'
import { BackButton, Button } from './button'
import { theme } from './theme'

describe('Button', () => {
  it('presses when enabled', async () => {
    const onPress = jest.fn()
    await render(<Button title="Log" onPress={onPress} />)

    await fireEvent.press(screen.getByRole('button', { name: 'Log' }))

    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('refuses presses and reports busy while loading', async () => {
    const onPress = jest.fn()
    await render(<Button title="Logging…" loading onPress={onPress} />)

    const button = screen.getByRole('button', { name: 'Logging…' })
    await fireEvent.press(button)

    expect(onPress).not.toHaveBeenCalled()
    expect(button).toBeBusy()
    expect(button).toBeDisabled()
  })

  it('reports not busy once loading ends, so Android drops the busy state', async () => {
    const view = await render(<Button title="Dial in" loading />)
    await view.rerender(
      <Button title="Dial in" accessibilityState={{ selected: true }} />,
    )

    expect(
      screen.getByRole('button', { name: 'Dial in' }).props.accessibilityState,
    ).toMatchObject({ selected: true, busy: false })
  })

  it("keeps a caller's own busy state", async () => {
    await render(
      <Button title="Trying again" accessibilityState={{ busy: true }} />,
    )

    expect(screen.getByRole('button', { name: 'Trying again' })).toBeBusy()
  })

  it('names a Back button by its title alone, not its glyph', async () => {
    await render(<BackButton title="Back" onPress={() => {}} />)

    expect(screen.getByLabelText('Back')).toBe(
      screen.getByRole('button', { name: 'Back' }),
    )
  })

  it('wraps a long label inside the button with room above and below, so large text grows the button instead of clipping', async () => {
    await render(<Button title="Delete grinder and 70 brews" />)

    const label = StyleSheet.flatten(
      screen.getByText('Delete grinder and 70 brews').props.style,
    )
    const button = StyleSheet.flatten(
      screen.getByRole('button', { name: 'Delete grinder and 70 brews' }).props
        .style,
    )
    expect(label.flexShrink).toBe(1)
    expect(label.textAlign).toBe('center')
    expect(button.paddingVertical).toBe(theme.space(2))
  })

  it('passes its icon the unscaled size on Android at the largest text size', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android')
    const window = Dimensions.get('window')
    try {
      await act(() => Dimensions.set({ window: { ...window, fontScale: 2 } }))
      await render(
        <Button
          title="Dial in"
          size="sm"
          icon={{ ios: 'scope', android: 'my_location' }}
        />,
      )

      expect(symbolBox()).toEqual({ size: 16, width: 32 })
    } finally {
      await act(() => Dimensions.set({ window }))
      platform.restore()
    }
  })
})
