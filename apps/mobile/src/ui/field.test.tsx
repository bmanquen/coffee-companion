import { fireEvent, render, screen } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { Field, fieldTestId } from './fields'

const LONG_NAME =
  'EK43 S with SSP Ultra Low Fines Unimodal Burrs, Aligned and Calibrated'

function renderName(multiline = false) {
  return render(
    <Field
      label="Name"
      value={LONG_NAME}
      multiline={multiline}
      onChange={() => {}}
    />,
  )
}

describe('Field on Android', () => {
  let platform: jest.ReplaceProperty<typeof Platform.OS>
  beforeEach(() => {
    platform = jest.replaceProperty(Platform, 'OS', 'android')
  })
  afterEach(() => {
    platform.restore()
  })

  it('shows a long saved value from its start until the field is focused, then lets the tap place the cursor', async () => {
    await renderName()
    const input = () => screen.getByTestId(fieldTestId('Name'))
    expect(input().props.selection).toEqual({ start: 0, end: 0 })

    await fireEvent(input(), 'pressIn')
    await fireEvent(input(), 'focus')
    expect(input().props.selection).toBeUndefined()

    await fireEvent(input(), 'blur')
    expect(input().props.selection).toEqual({ start: 0, end: 0 })
  })

  it('puts the cursor at the end when Next focuses the field without a tap, then lets go once Android reports it', async () => {
    await renderName()
    const input = () => screen.getByTestId(fieldTestId('Name'))

    await fireEvent(input(), 'focus')
    expect(input().props.selection).toEqual({
      start: LONG_NAME.length,
      end: LONG_NAME.length,
    })

    await fireEvent(input(), 'selectionChange', {
      nativeEvent: {
        selection: { start: LONG_NAME.length, end: LONG_NAME.length },
      },
    })
    expect(input().props.selection).toBeUndefined()
  })

  it('treats a touch that turned into a scroll as no tap, so a later Next still puts the cursor at the end', async () => {
    await renderName()
    const input = () => screen.getByTestId(fieldTestId('Name'))

    await fireEvent(input(), 'pressIn')
    await fireEvent(input(), 'touchCancel')
    await fireEvent(input(), 'focus')

    expect(input().props.selection).toEqual({
      start: LONG_NAME.length,
      end: LONG_NAME.length,
    })
  })

  it('keeps showing the start when autofill changes the text of an unfocused field', async () => {
    const view = await render(
      <Field label="Name" value="" onChange={() => {}} />,
    )
    await fireEvent.changeText(
      screen.getByTestId(fieldTestId('Name')),
      LONG_NAME,
    )
    await view.rerender(
      <Field label="Name" value={LONG_NAME} onChange={() => {}} />,
    )

    expect(screen.getByTestId(fieldTestId('Name')).props.selection).toEqual({
      start: 0,
      end: 0,
    })
  })

  it('leaves a multiline field alone', async () => {
    await renderName(true)
    expect(
      screen.getByTestId(fieldTestId('Name')).props.selection,
    ).toBeUndefined()
  })
})

it('leaves the field alone on iOS', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'ios')
  try {
    await renderName()
    expect(
      screen.getByTestId(fieldTestId('Name')).props.selection,
    ).toBeUndefined()
  } finally {
    platform.restore()
  }
})
