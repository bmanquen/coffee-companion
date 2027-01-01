import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { TextInput } from 'react-native'
import { SignedInHome, renderApp } from '../test/render-app'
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
  COLD_BREW,
  LABEL_BREW_ENVIRONMENT,
  LABEL_BREW_METHOD,
  LABEL_METHOD,
  LABEL_WATER,
  LABEL_WATER_TEMP,
  SELECT_BREW_ENVIRONMENT_ERROR,
  SELECT_METHOD_ERROR,
} from './copy'
import type { MethodBrewApi, MethodBrewRow } from './types'

const BREW: MethodBrewRow = {
  id: 'cold-1',
  coffeeName: 'Huila',
  roasterName: 'Onyx',
  methodName: '',
  grindSetting: '28',
  dose: '100',
  water: '1000',
  time: 1080,
  sealed: false,
  isDialedIn: false,
  brewingDeviceId: null,
}

function fakeApi(rows: Array<MethodBrewRow>): MethodBrewApi {
  return {
    list: jest.fn(() => Promise.resolve({ items: rows, total: rows.length })),
    catalog: jest.fn(() =>
      Promise.resolve({
        coffees: [{ id: 'coffee-huila', name: 'Huila', label: 'Huila · Onyx' }],
        methods: [],
        grinders: [{ id: 'grinder-ode', name: 'Ode' }],
        devices: [{ id: 'device-toddy', name: 'Toddy' }],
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

async function openColdBrew() {
  const aeroPress = fakeApi([{ ...BREW, id: 'aero-1', time: 90 }])
  const coldBrew = fakeApi([BREW])
  await renderApp(
    <SignedInHome
      name="Ada Lovelace"
      userId="user-ada"
      onSignOut={() => {}}
      aeroPress={aeroPress}
      coldBrew={coldBrew}
    />,
  )
  await pick(LABEL_BREW_METHOD, 'coldbrew')
  await screen.findByTestId(`${COLD_BREW.rowTestIdPrefix}${BREW.id}`)
  return { aeroPress, coldBrew }
}

async function openForm() {
  await fireEvent.press(screen.getByTestId(COLD_BREW.logBrewTestId))
  await screen.findByText(COLD_BREW.logHeading)
  await waitFor(() =>
    expect(
      screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)).props
        .accessibilityState?.disabled,
    ).toBeFalsy(),
  )
}

describe('Cold Brew on the Brews tab', () => {
  it('lists cold brews with their steep time in hours, and no method', async () => {
    const { aeroPress } = await openColdBrew()

    expect(screen.getByRole('header', { name: COLD_BREW.name })).toBeTruthy()
    expect(
      screen.getByText(
        'Grind 28 · Dose 100g · Water 1000g · Ratio 1:10 · Steep 18h',
      ),
    ).toBeTruthy()
    expect(screen.queryByTestId(AEROPRESS.listTestId)).toBeNull()
    expect(aeroPress.list).not.toHaveBeenCalled()
  })

  it('asks for a brew environment, and no method or water temp', async () => {
    await openColdBrew()
    await openForm()

    // Web's wording: a Cold Brew, not a "Cold Brew Brew".
    expect(screen.getByText('Log Cold Brew')).toBeTruthy()
    expect(screen.queryByTestId(selectTriggerTestId(LABEL_METHOD))).toBeNull()
    expect(screen.queryByTestId(fieldTestId(LABEL_WATER_TEMP))).toBeNull()
    const focus = jest.spyOn(TextInput.prototype, 'focus')
    try {
      await fireEvent(
        screen.getByTestId(fieldTestId(COLD_BREW.labelTimeMinor)),
        'submitEditing',
      )
      expect(focus.mock.contexts.map((input) => input.props.testID)).toEqual([
        fieldTestId(LABEL_GRIND),
      ])
    } finally {
      focus.mockRestore()
    }
    await fireEvent.press(screen.getByTestId(COLD_BREW.logTestId))
    expect(screen.getByText(SELECT_BREW_ENVIRONMENT_ERROR)).toBeTruthy()
    expect(screen.queryByText(SELECT_METHOD_ERROR)).toBeNull()
    // Dose, water and steep time.
    expect(screen.getAllByText(ENTER_A_NUMBER)).toHaveLength(3)
  })

  it('logs a brew through the Cold Brew API with its steep time in minutes', async () => {
    const { aeroPress, coldBrew } = await openColdBrew()
    await openForm()

    await pick(LABEL_COFFEE, 'coffee-huila')
    await pick(LABEL_GRINDER, 'grinder-ode')
    await pick(LABEL_DEVICE, 'device-toddy')
    await pick(LABEL_BREW_ENVIRONMENT, 'Fridge')
    await type(LABEL_DOSE, '100')
    await type(LABEL_WATER, '1000')
    await type(COLD_BREW.labelTimeMajor, '18')
    await type(COLD_BREW.labelTimeMinor, '30')
    await type(LABEL_GRIND, '28')
    const listReads = jest.mocked(coldBrew.list).mock.calls.length
    await fireEvent.press(screen.getByTestId(COLD_BREW.logTestId))

    await waitFor(() =>
      expect(screen.queryByTestId(COLD_BREW.formTestId)).toBeNull(),
    )
    expect(jest.mocked(coldBrew.create).mock.calls[0][0]).toStrictEqual({
      coffeeId: 'coffee-huila',
      methodId: '',
      grinderId: 'grinder-ode',
      brewingDeviceId: 'device-toddy',
      roastDate: null,
      dose: '100',
      water: '1000',
      time: 1110,
      waterTemp: null,
      brewEnvironment: 'Fridge',
      grindSetting: '28',
      notes: null,
    })
    expect(aeroPress.create).not.toHaveBeenCalled()
    expect(jest.mocked(coldBrew.list).mock.calls.length).toBeGreaterThan(
      listReads,
    )
  })
})
