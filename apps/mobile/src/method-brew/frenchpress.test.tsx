import {
  fireEvent,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { SignedInHome, renderApp } from '../test/render-app'
import { TAB_ESPRESSO_TEST_ID } from '../coffees/copy'
import {
  LABEL_COFFEE,
  LABEL_DEVICE,
  LABEL_DOSE,
  LABEL_GRIND,
  LABEL_GRINDER,
} from '../espresso/copy'
import {
  fieldTestId,
  selectOptionTestId,
  selectTriggerTestId,
} from '../ui/fields'
import {
  FRENCH_PRESS,
  LABEL_BREW_METHOD,
  LABEL_METHOD,
  LABEL_WATER,
  LABEL_WATER_TEMP,
  POUR_OVER,
} from './copy'
import type { MethodBrewApi, MethodBrewRow } from './types'

const PRESS: MethodBrewRow = {
  id: 'press-1',
  coffeeName: 'Huila · Onyx',
  methodName: 'Hoffmann',
  grindSetting: '30',
  dose: '30',
  water: '500',
  time: 240,
  sealed: false,
}

function fakeApi(rows: Array<MethodBrewRow>): MethodBrewApi {
  return {
    list: jest.fn(() => Promise.resolve({ items: rows, total: rows.length })),
    catalog: jest.fn(() =>
      Promise.resolve({
        coffees: [{ id: 'coffee-huila', name: 'Huila', label: 'Huila · Onyx' }],
        methods: [{ id: 'method-hoffmann', name: 'Hoffmann' }],
        grinders: [{ id: 'grinder-ode', name: 'Ode' }],
        devices: [{ id: 'device-bodum', name: 'Chambord' }],
      }),
    ),
    latest: jest.fn(() => Promise.resolve(null)),
    addMethod: jest.fn(() => Promise.reject(new Error('unused'))),
    create: jest.fn(() => Promise.resolve()),
  }
}

async function pick(label: string, optionId: string) {
  await fireEvent.press(screen.getByTestId(selectTriggerTestId(label)))
  await fireEvent.press(await screen.findByTestId(selectOptionTestId(optionId)))
}

const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(fieldTestId(label)), text)

async function openFrenchPress() {
  const pourOver = fakeApi([{ ...PRESS, id: 'pour-1', time: 165 }])
  const frenchPress = fakeApi([PRESS])
  await renderApp(
    <SignedInHome
      name="Ada Lovelace"
      userId="user-ada"
      onSignOut={() => {}}
      pourOver={pourOver}
      frenchPress={frenchPress}
    />,
  )
  await fireEvent.press(screen.getByTestId(TAB_ESPRESSO_TEST_ID))
  await pick(LABEL_BREW_METHOD, 'frenchpress')
  await screen.findByTestId(`${FRENCH_PRESS.rowTestIdPrefix}${PRESS.id}`)
  return { pourOver, frenchPress }
}

describe('French Press on the Brews tab', () => {
  it('lists French Press brews with their steep time', async () => {
    const { pourOver } = await openFrenchPress()

    expect(
      screen.getByRole('header', { name: FRENCH_PRESS.name }),
    ).toBeTruthy()
    expect(
      screen.getByText(
        'Hoffmann · Grind 30 · Dose 30g · Water 500g · Ratio 1:16.67 · Steep 4m',
      ),
    ).toBeTruthy()
    // Pour Over's log is neither shown nor read.
    expect(screen.queryByTestId(POUR_OVER.listTestId)).toBeNull()
    expect(pourOver.list).not.toHaveBeenCalled()
  })

  it('logs a brew through the French Press API and shows the list again', async () => {
    const { pourOver, frenchPress } = await openFrenchPress()
    await fireEvent.press(screen.getByTestId(FRENCH_PRESS.logBrewTestId))
    await screen.findByText(FRENCH_PRESS.logHeading)
    await waitFor(() =>
      expect(
        screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)).props
          .accessibilityState?.disabled,
      ).toBeFalsy(),
    )

    await pick(LABEL_COFFEE, 'coffee-huila')
    await pick(LABEL_METHOD, 'method-hoffmann')
    await pick(LABEL_GRINDER, 'grinder-ode')
    await pick(LABEL_DEVICE, 'device-bodum')
    await type(LABEL_DOSE, '30')
    await type(LABEL_WATER, '500')
    await type(FRENCH_PRESS.labelTimeMajor, '4')
    await type(FRENCH_PRESS.labelTimeMinor, '30')
    await type(LABEL_WATER_TEMP, '96')
    await type(LABEL_GRIND, '30')
    const listReads = jest.mocked(frenchPress.list).mock.calls.length
    await fireEvent.press(screen.getByTestId(FRENCH_PRESS.logTestId))

    await waitFor(() =>
      expect(screen.queryByTestId(FRENCH_PRESS.formTestId)).toBeNull(),
    )
    expect(frenchPress.create).toHaveBeenCalledWith({
      coffeeId: 'coffee-huila',
      methodId: 'method-hoffmann',
      grinderId: 'grinder-ode',
      brewingDeviceId: 'device-bodum',
      roastDate: null,
      dose: '30',
      water: '500',
      time: 270,
      waterTemp: 96,
      brewEnvironment: null,
      grindSetting: '30',
      notes: null,
    })
    expect(pourOver.create).not.toHaveBeenCalled()
    expect(jest.mocked(frenchPress.list).mock.calls.length).toBeGreaterThan(
      listReads,
    )
    expect(screen.getByTestId(FRENCH_PRESS.logBrewTestId)).toBeTruthy()
  })
})
