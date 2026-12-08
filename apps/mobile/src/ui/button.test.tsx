import { fireEvent, render, screen } from '@testing-library/react-native'
import { BackButton, Button } from './button'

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

  it('names a Back button by its title alone, not its glyph', async () => {
    await render(<BackButton title="Back" onPress={() => {}} />)

    expect(screen.getByLabelText('Back')).toBe(
      screen.getByRole('button', { name: 'Back' }),
    )
  })
})
