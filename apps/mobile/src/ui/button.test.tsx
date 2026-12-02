import { fireEvent, render, screen } from '@testing-library/react-native'
import { Button } from './button'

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
})
