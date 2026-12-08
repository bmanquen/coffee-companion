import {
  fireEvent,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { SignedInHome, renderApp } from '../test/render-app'
import { TAB_ESPRESSO_TEST_ID } from '../coffees/copy'
import {
  ENTER_A_NUMBER,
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
  AEROPRESS,
  FRENCH_PRESS,
  LABEL_BREW_METHOD,
  LABEL_METHOD,
  LABEL_WATER,
  LABEL_WATER_TEMP,
} from './copy'
import type { MethodBrewApi, MethodBrewRow } from './types'

const BREW: MethodBrewRow = {
  id: 'aero-1',
  coffeeName: 'Huila · Onyx',
  methodName: 'Inverted',
  grindSetting: '18',
  dose: '15',
  water: '220',
  time: 90,
  sealed: false,
}

function fakeApi(rows: Array<MethodBrewRow>): MethodBrewApi {
  return {
    list: jest.fn(() => Promise.resolve({ items: rows, total: rows.length })),
    catalog: jest.fn(() =>
      Promise.resolve({
        coffees: [{ id: 'coffee-huila', name: 'Huila', label: 'Huila · Onyx' }],
        methods: [{ id: 'method-inverted', name: 'Inverted' }],
        grinders: [{ id: 'grinder-ode', name: 'Ode' }],
        devices: [{ id: 'device-go', name: 'AeroPress Go' }],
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

async function openAeroPress() {
  const frenchPress = fakeApi([{ ...BREW, id: 'press-1', time: 240 }])
  const aeroPress = fakeApi([BREW])
  await renderApp(
    <SignedInHome
      name="Ada Lovelace"
      userId="user-ada"
      onSignOut={() => {}}
      frenchPress={frenchPress}
      aeroPress={aeroPress}
    />,
  )
  await fireEvent.press(screen.getByTestId(TAB_ESPRESSO_TEST_ID))
  await pick(LABEL_BREW_METHOD, 'aeropress')
  await screen.findByTestId(`${AEROPRESS.rowTestIdPrefix}${BREW.id}`)
  return { frenchPress, aeroPress }
}

async function openForm() {
  await fireEvent.press(screen.getByTestId(AEROPRESS.logBrewTestId))
  await screen.findByText(AEROPRESS.logHeading)
  await waitFor(() =>
    expect(
      screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)).props
        .accessibilityState?.disabled,
    ).toBeFalsy(),
  )
}

describe('AeroPress on the Brews tab', () => {
  it('lists AeroPress brews with their steep time', async () => {
    const { frenchPress } = await openAeroPress()

    expect(screen.getByRole('header', { name: AEROPRESS.name })).toBeTruthy()
    expect(
      screen.getByText(
        'Inverted · Grind 18 · Dose 15g · Water 220g · Ratio 1:14.67 · Steep 1m 30s',
      ),
    ).toBeTruthy()
    // French Press's log is neither shown nor read.
    expect(screen.queryByTestId(FRENCH_PRESS.listTestId)).toBeNull()
    expect(frenchPress.list).not.toHaveBeenCalled()
  })

  it('asks for no water temp, since AeroPress brews have none', async () => {
    await openAeroPress()
    await openForm()

    expect(screen.queryByTestId(fieldTestId(LABEL_WATER_TEMP))).toBeNull()
    await fireEvent.press(screen.getByTestId(AEROPRESS.logTestId))
    // Dose, water and steep time; no fourth for water temp.
    expect(screen.getAllByText(ENTER_A_NUMBER)).toHaveLength(3)
  })

  it('logs a brew through the AeroPress API and shows the list again', async () => {
    const { frenchPress, aeroPress } = await openAeroPress()
    await openForm()

    await pick(LABEL_COFFEE, 'coffee-huila')
    await pick(LABEL_METHOD, 'method-inverted')
    await pick(LABEL_GRINDER, 'grinder-ode')
    await pick(LABEL_DEVICE, 'device-go')
    await type(LABEL_DOSE, '15')
    await type(LABEL_WATER, '220')
    await type(AEROPRESS.labelTimeMajor, '1')
    await type(AEROPRESS.labelTimeMinor, '30')
    await type(LABEL_GRIND, '18')
    const listReads = jest.mocked(aeroPress.list).mock.calls.length
    await fireEvent.press(screen.getByTestId(AEROPRESS.logTestId))

    await waitFor(() =>
      expect(screen.queryByTestId(AEROPRESS.formTestId)).toBeNull(),
    )
    const sent = jest.mocked(aeroPress.create).mock.calls[0][0]
    expect(sent).toStrictEqual({
      coffeeId: 'coffee-huila',
      methodId: 'method-inverted',
      grinderId: 'grinder-ode',
      brewingDeviceId: 'device-go',
      roastDate: null,
      dose: '15',
      water: '220',
      time: 90,
      waterTemp: null,
      brewEnvironment: null,
      grindSetting: '18',
      notes: null,
    })
    expect(frenchPress.create).not.toHaveBeenCalled()
    expect(jest.mocked(aeroPress.list).mock.calls.length).toBeGreaterThan(
      listReads,
    )
    expect(screen.getByTestId(AEROPRESS.logBrewTestId)).toBeTruthy()
  })
})
