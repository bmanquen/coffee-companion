import { fireEvent, render, screen } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { Field, fieldTestId } from './fields'

const LONG_NAME =
  'EK43 S with SSP Ultra Low Fines Unimodal Burrs, Aligned and Calibrated'

const input = () => screen.getByTestId(fieldTestId('Name'))

describe('Field on Android', () => {
  let platform: jest.ReplaceProperty<typeof Platform.OS>
  beforeEach(() => {
    platform = jest.replaceProperty(Platform, 'OS', 'android')
  })
  afterEach(() => {
    platform.restore()
  })

  it('wraps a text field so a long saved value shows in full, and its return key still finishes the field', async () => {
    await render(<Field label="Name" value={LONG_NAME} onChange={() => {}} />)

    expect(input().props.multiline).toBe(true)
    expect(input().props.returnKeyType).toBe('done')
    expect(input().props.submitBehavior).toBe('blurAndSubmit')
  })

  it('keeps Next moving to the following field when wrapped', async () => {
    const onNext = jest.fn()
    await render(
      <Field
        label="Name"
        value={LONG_NAME}
        onChange={() => {}}
        onNext={onNext}
      />,
    )

    expect(input().props.returnKeyType).toBe('next')
    expect(input().props.submitBehavior).toBe('submit')
    await fireEvent(input(), 'submitEditing')
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('turns pasted line breaks into spaces, so a wrapped name stays one line of text', async () => {
    const onChange = jest.fn()
    await render(<Field label="Name" value="" onChange={onChange} />)

    await fireEvent.changeText(input(), 'Comandante\nC40\r\nMK4\rS\u2028Black')

    expect(onChange).toHaveBeenCalledWith('Comandante C40 MK4 S Black')
  })

  it('keeps line breaks in a notes field', async () => {
    const onChange = jest.fn()
    await render(<Field label="Name" value="" multiline onChange={onChange} />)

    await fireEvent.changeText(input(), 'Bright\nJuicy')

    expect(onChange).toHaveBeenCalledWith('Bright\nJuicy')
  })

  it('keeps passwords and number pads on one line', async () => {
    await render(
      <>
        <Field
          label="Password"
          value="hunter2"
          secureTextEntry
          onChange={() => {}}
        />
        <Field
          label="Dose"
          value="18"
          keyboardType="decimal-pad"
          onChange={() => {}}
        />
      </>,
    )

    expect(screen.getByTestId(fieldTestId('Password')).props.multiline).toBe(
      false,
    )
    expect(screen.getByTestId(fieldTestId('Dose')).props.multiline).toBe(false)
  })
})

it('keeps a text field on one line on iOS', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'ios')
  try {
    const onChange = jest.fn()
    await render(<Field label="Name" value={LONG_NAME} onChange={onChange} />)

    expect(input().props.multiline).toBe(false)
    await fireEvent.changeText(input(), 'a\nb')
    expect(onChange).toHaveBeenCalledWith('a\nb')
  } finally {
    platform.restore()
  }
})
