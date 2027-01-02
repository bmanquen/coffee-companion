import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import {
  NAME_MAX_LENGTH,
  NAME_TOO_LONG,
} from '@coffee-companion/api/lib/text-limits'
import { SignedInHome, openTab, renderApp } from '../test/render-app'
import { ACCOUNT_EQUIPMENT_TEST_ID } from '../account/copy'
import { TRY_AGAIN } from '../espresso/copy'
import { idleEspressoApi } from '../espresso/types'
import { writeHostTreeArtifacts } from '../test/host-tree'
import { pressedStyle } from '../test/press'
import { theme } from '../ui/theme'
import {
  fieldTestId,
  selectAddTestId,
  selectSearchTestId,
  selectTriggerTestId,
  selectValueTestId,
} from '../ui/fields'
import {
  CANCEL,
  ENTER_A_BRAND,
  ENTER_A_NAME,
  EQUIPMENT_CONFIRM_DELETE_TEST_ID,
  EQUIPMENT_DELETE_TEST_ID,
  EQUIPMENT_FORM_ERROR_TEST_ID,
  EQUIPMENT_FORM_TEST_ID,
  EQUIPMENT_LIST_TEST_ID,
  EQUIPMENT_SAVE_TEST_ID,
  ERROR_LOAD_PLAN,
  GEAR,
  GEAR_ROW_TEST_ID_PREFIX,
  LABEL_BRAND,
  LABEL_NAME,
  LABEL_TYPE,
  LOADING_EQUIPMENT,
  SELECT_A_TYPE,
} from './copy'
import type { PlanId } from '@coffee-companion/api/lib/plan'
import type { EspressoApi } from '../espresso/types'
import type { Equipment, EquipmentApi } from './types'

const mockInsets = { top: 0, right: 0, bottom: 0, left: 0 }

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => mockInsets,
}))

const EQUIPMENT: Equipment = {
  grinders: [{ id: 'grinder-niche', name: 'Zero', brand: 'Niche' }],
  devices: [
    {
      id: 'device-v60',
      name: 'V60 02',
      brand: 'Hario',
      typeId: 'type-pour-over',
      typeName: 'Pour Over',
    },
    {
      id: 'device-linea',
      name: 'Linea Mini',
      brand: 'La Marzocco',
      typeId: 'type-espresso',
      typeName: 'Espresso',
    },
  ],
}

const TYPES = [
  { id: 'type-espresso', name: 'Espresso' },
  { id: 'type-pour-over', name: 'Pour Over' },
]

function fakeApi(overrides: Partial<EquipmentApi> = {}, plan: PlanId = 'free') {
  const api: EquipmentApi = {
    list: jest.fn(() => Promise.resolve(EQUIPMENT)),
    plan: jest.fn(() => Promise.resolve(plan)),
    deviceTypes: jest.fn(() => Promise.resolve(TYPES)),
    addDeviceType: jest.fn((name: string) =>
      Promise.resolve({ id: `type-${name}`, name }),
    ),
    save: jest.fn(() => Promise.resolve()),
    brewCount: jest.fn(() => Promise.resolve(3)),
    remove: jest.fn(() => Promise.resolve()),
    ...overrides,
  }
  return api
}

async function openEquipment(
  api: EquipmentApi,
  espresso: EspressoApi = idleEspressoApi,
) {
  const view = await renderApp(
    <SignedInHome
      name="Ada Lovelace"
      userId="user-ada"
      onSignOut={() => {}}
      espresso={espresso}
      equipment={api}
    />,
  )
  await openTab('/account')
  await fireEvent.press(await screen.findByTestId(ACCOUNT_EQUIPMENT_TEST_ID))
  await screen.findByTestId(`${GEAR_ROW_TEST_ID_PREFIX}grinder-niche`)
  return view
}

async function showDevices() {
  await fireEvent.press(screen.getByTestId(GEAR.device.tabTestId))
  await screen.findByTestId(`${GEAR_ROW_TEST_ID_PREFIX}device-linea`)
}

const selected = (kind: 'grinder' | 'device') =>
  screen.getByTestId(GEAR[kind].tabTestId).props.accessibilityState?.selected

const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(fieldTestId(label)), text)

describe('Equipment', () => {
  it("shows one kind of gear at a time, and says Free's limit in place of Add once it is reached", async () => {
    const view = await openEquipment(fakeApi())

    expect(screen.getByTestId(EQUIPMENT_LIST_TEST_ID)).toBeTruthy()
    expect(selected('grinder')).toBe(true)
    expect(selected('device')).toBe(false)
    expect(screen.getByText('Zero')).toBeTruthy()
    expect(screen.getByText('Niche')).toBeTruthy()
    expect(screen.queryByText('Niche Zero')).toBeNull()
    expect(screen.queryByText('V60 02')).toBeNull()
    expect(
      await screen.findByText('Free holds 1 Grinder. Subscribe to add more.'),
    ).toBeTruthy()
    expect(screen.queryByTestId(GEAR.grinder.addTestId)).toBeNull()

    await showDevices()

    expect(selected('device')).toBe(true)
    expect(screen.getByText('V60 02')).toBeTruthy()
    expect(screen.getByText('Hario · Pour Over')).toBeTruthy()
    expect(screen.getByText('Linea Mini')).toBeTruthy()
    expect(screen.getByText('La Marzocco · Espresso')).toBeTruthy()
    expect(screen.queryByText('Zero')).toBeNull()
    expect(screen.queryByText(/holds/)).toBeNull()
    expect(screen.getByTestId(GEAR.device.addTestId)).toBeTruthy()
    writeHostTreeArtifacts(view)
  })

  it('keeps a pressed idle tab label readable on the pressed background', async () => {
    await openEquipment(fakeApi())
    const tab = screen.getByTestId(GEAR.device.tabTestId)

    const style = await pressedStyle(GEAR.device.tabTestId)

    expect(style.backgroundColor).toBe(theme.colors.accent)
    expect(
      StyleSheet.flatten(within(tab).getByText(GEAR.device.heading).props.style)
        .color,
    ).toBe(theme.colors.foreground)
  })

  it('lets a tab label wrap centred, with room above and below, at large text sizes', async () => {
    await openEquipment(fakeApi())
    const tab = screen.getByTestId(GEAR.device.tabTestId)

    expect(StyleSheet.flatten(tab.props.style).paddingVertical).toBe(
      theme.space(2),
    )
    expect(
      StyleSheet.flatten(within(tab).getByText(GEAR.device.heading).props.style)
        .textAlign,
    ).toBe('center')
  })

  it('keeps the delete confirmation above the gesture bar', async () => {
    mockInsets.bottom = 48
    try {
      await openEquipment(fakeApi())
      await fireEvent.press(
        screen.getByTestId(`${GEAR_ROW_TEST_ID_PREFIX}grinder-niche`),
      )
      await fireEvent.press(await screen.findByTestId(EQUIPMENT_DELETE_TEST_ID))
      await screen.findByTestId(EQUIPMENT_CONFIRM_DELETE_TEST_ID)

      expect(
        StyleSheet.flatten(
          screen.getByTestId(EQUIPMENT_FORM_TEST_ID).props
            .contentContainerStyle,
        ).paddingBottom,
      ).toBe(theme.space(8) + 48)
    } finally {
      mockInsets.bottom = 0
    }
  })

  it('offers no Add while equipment is still loading', async () => {
    const api = fakeApi({ list: jest.fn(() => new Promise(() => {})) })
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        onSignOut={() => {}}
        espresso={idleEspressoApi}
        equipment={api}
      />,
      { initialUrl: '/equipment' },
    )

    expect(await screen.findByLabelText(LOADING_EQUIPMENT)).toBeTruthy()
    await waitFor(() => expect(api.plan).toHaveBeenCalled())
    await act(() => Promise.resolve())
    expect(screen.queryByTestId(GEAR.grinder.addTestId)).toBeNull()
  })

  it('opens a link to brewing devices on that kind', async () => {
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        onSignOut={() => {}}
        espresso={idleEspressoApi}
        equipment={fakeApi()}
      />,
      { initialUrl: '/equipment?kind=device' },
    )

    expect(
      await screen.findByTestId(`${GEAR_ROW_TEST_ID_PREFIX}device-v60`),
    ).toBeTruthy()
    expect(selected('device')).toBe(true)
    expect(screen.queryByText('Zero')).toBeNull()
  })

  it('offers Add on a Plan without limits', async () => {
    await openEquipment(fakeApi({}, 'pro'))

    expect(await screen.findByTestId(GEAR.grinder.addTestId)).toBeTruthy()
    expect(screen.queryByText(/holds/)).toBeNull()
  })

  it('adds a brewing device of a new type, and the brew forms see it', async () => {
    const api = fakeApi()
    const espresso: EspressoApi = {
      ...idleEspressoApi,
      load: jest.fn(idleEspressoApi.load),
    }
    await openEquipment(api, espresso)
    const espressoLoads = jest.mocked(espresso.load).mock.calls.length
    const listReads = jest.mocked(api.list).mock.calls.length

    await showDevices()
    await fireEvent.press(screen.getByTestId(GEAR.device.addTestId))
    expect(await screen.findByText(GEAR.device.add)).toBeTruthy()
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))
    expect(screen.getByText(ENTER_A_NAME)).toBeTruthy()
    expect(screen.getByText(ENTER_A_BRAND)).toBeTruthy()
    expect(screen.getByText(SELECT_A_TYPE)).toBeTruthy()
    expect(api.save).not.toHaveBeenCalled()

    await type(LABEL_NAME, ' Chemex 6-cup ')
    await type(LABEL_BRAND, 'Chemex')
    await waitFor(() =>
      expect(
        screen.getByTestId(selectTriggerTestId(LABEL_TYPE)).props
          .accessibilityState?.disabled,
      ).toBeFalsy(),
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId(LABEL_TYPE)))
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId(LABEL_TYPE)),
      'Siphon',
    )
    await fireEvent.press(screen.getByTestId(selectAddTestId(LABEL_TYPE)))
    expect(
      (await screen.findByTestId(selectValueTestId(LABEL_TYPE))).props.children,
    ).toBe('Siphon')
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))

    await screen.findByTestId(EQUIPMENT_LIST_TEST_ID)
    expect(selected('device')).toBe(true)
    expect(screen.getByText('V60 02')).toBeTruthy()
    expect(api.addDeviceType).toHaveBeenCalledWith('Siphon')
    expect(api.save).toHaveBeenCalledWith({
      kind: 'device',
      name: 'Chemex 6-cup',
      brand: 'Chemex',
      typeId: 'type-Siphon',
    })
    await waitFor(() =>
      expect(jest.mocked(api.list).mock.calls.length).toBeGreaterThan(
        listReads,
      ),
    )
    await openTab('/')
    await waitFor(() =>
      expect(jest.mocked(espresso.load).mock.calls.length).toBeGreaterThan(
        espressoLoads,
      ),
    )
  })

  it('renames a grinder, keeping its id', async () => {
    const api = fakeApi()
    await openEquipment(api)

    await fireEvent.press(
      screen.getByTestId(`${GEAR_ROW_TEST_ID_PREFIX}grinder-niche`),
    )
    expect(await screen.findByText(GEAR.grinder.edit)).toBeTruthy()
    expect(screen.getByTestId(fieldTestId(LABEL_NAME)).props.value).toBe('Zero')
    for (const label of [LABEL_NAME, LABEL_BRAND]) {
      expect(screen.getByTestId(fieldTestId(label)).props.maxLength).toBe(
        NAME_MAX_LENGTH,
      )
    }
    expect(
      screen.getByTestId(fieldTestId(LABEL_NAME)).props.returnKeyType,
    ).toBe('next')
    expect(
      screen.getByTestId(fieldTestId(LABEL_BRAND)).props.returnKeyType,
    ).toBe('done')
    expect(
      screen.getByTestId(EQUIPMENT_FORM_TEST_ID).props.keyboardDismissMode,
    ).toBe('interactive')
    expect(screen.queryByTestId(selectTriggerTestId(LABEL_TYPE))).toBeNull()
    await type(LABEL_NAME, 'Zero (Black)')
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))

    await screen.findByTestId(EQUIPMENT_LIST_TEST_ID)
    expect(api.save).toHaveBeenCalledWith({
      kind: 'grinder',
      id: 'grinder-niche',
      name: 'Zero (Black)',
      brand: 'Niche',
    })
  })

  it('asks to shorten a saved name and brand over the limit before saving an edit', async () => {
    const api = fakeApi({
      list: jest.fn(() =>
        Promise.resolve({
          ...EQUIPMENT,
          grinders: [
            {
              id: 'grinder-niche',
              name: 'Z'.repeat(121),
              brand: 'N'.repeat(121),
            },
          ],
        }),
      ),
    })
    await openEquipment(api)
    await fireEvent.press(
      screen.getByTestId(`${GEAR_ROW_TEST_ID_PREFIX}grinder-niche`),
    )
    expect(await screen.findByText(GEAR.grinder.edit)).toBeTruthy()
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))

    expect(screen.getAllByText(NAME_TOO_LONG)).toHaveLength(2)
    expect(api.save).not.toHaveBeenCalled()
  })

  it("shows the server's refusal and keeps the form", async () => {
    const conflict = Object.assign(
      new Error('A brewing device with this name already exists'),
      { data: { code: 'CONFLICT' } },
    )
    const api = fakeApi({ save: jest.fn(() => Promise.reject(conflict)) })
    await openEquipment(api)
    await showDevices()

    await fireEvent.press(
      screen.getByTestId(`${GEAR_ROW_TEST_ID_PREFIX}device-v60`),
    )
    expect(
      (await screen.findByTestId(selectValueTestId(LABEL_TYPE))).props.children,
    ).toBe('Pour Over')
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))

    expect(
      (await screen.findByTestId(EQUIPMENT_FORM_ERROR_TEST_ID)).props.children,
    ).toBe('A brewing device with this name already exists')
    expect(screen.getByTestId(EQUIPMENT_FORM_TEST_ID)).toBeTruthy()
  })

  it('writes its own sentence for a gear limit refusal', async () => {
    const refusal = Object.assign(new Error('Server wording'), {
      data: {
        code: 'FORBIDDEN',
        gearLimit: { plan: 'free', limit: 3, item: 'brewingDevices' },
      },
    })
    const api = fakeApi({ save: jest.fn(() => Promise.reject(refusal)) })
    await openEquipment(api)
    await showDevices()

    await fireEvent.press(
      screen.getByTestId(`${GEAR_ROW_TEST_ID_PREFIX}device-v60`),
    )
    await screen.findByTestId(selectValueTestId(LABEL_TYPE))
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))

    expect(
      (await screen.findByTestId(EQUIPMENT_FORM_ERROR_TEST_ID)).props.children,
    ).toBe('Free holds 3 Brewing Devices. Subscribe to add more.')
  })

  it('marks Delete in red, like Delete account', async () => {
    await openEquipment(fakeApi())
    await fireEvent.press(
      screen.getByTestId(`${GEAR_ROW_TEST_ID_PREFIX}grinder-niche`),
    )
    const remove = await screen.findByTestId(EQUIPMENT_DELETE_TEST_ID)

    expect(
      StyleSheet.flatten(within(remove).getByText('Delete').props.style).color,
    ).toBe(theme.colors.destructive)
  })

  it('says how many brews a delete takes with it before deleting', async () => {
    const api = fakeApi()
    await openEquipment(api)

    await fireEvent.press(
      screen.getByTestId(`${GEAR_ROW_TEST_ID_PREFIX}grinder-niche`),
    )
    await fireEvent.press(await screen.findByTestId(EQUIPMENT_DELETE_TEST_ID))
    expect(
      await screen.findByText(
        'Are you sure you want to delete "Zero"? This also permanently deletes 3 brews made with it, including any you marked as dialed in. This cannot be undone.',
      ),
    ).toBeTruthy()
    expect(api.brewCount).toHaveBeenCalledWith('grinder', 'grinder-niche')

    await fireEvent.press(screen.getByText(CANCEL))
    expect(screen.queryByTestId(EQUIPMENT_CONFIRM_DELETE_TEST_ID)).toBeNull()
    expect(api.remove).not.toHaveBeenCalled()

    await fireEvent.press(screen.getByTestId(EQUIPMENT_DELETE_TEST_ID))
    const confirm = await screen.findByTestId(EQUIPMENT_CONFIRM_DELETE_TEST_ID)
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Delete grinder and 3 brews' }),
      ).toBeTruthy(),
    )
    await fireEvent.press(confirm)

    await screen.findByTestId(EQUIPMENT_LIST_TEST_ID)
    expect(api.remove).toHaveBeenCalledWith('grinder', 'grinder-niche')
  })

  it('drops the last count while a reopened confirmation counts again', async () => {
    const api = fakeApi()
    await openEquipment(api)
    await fireEvent.press(
      screen.getByTestId(`${GEAR_ROW_TEST_ID_PREFIX}grinder-niche`),
    )
    await fireEvent.press(await screen.findByTestId(EQUIPMENT_DELETE_TEST_ID))
    await screen.findByRole('button', { name: 'Delete grinder and 3 brews' })
    await fireEvent.press(screen.getByText(CANCEL))

    jest.mocked(api.brewCount).mockReturnValue(new Promise(() => {}))
    await fireEvent.press(screen.getByTestId(EQUIPMENT_DELETE_TEST_ID))

    expect(
      await screen.findByText(
        'Are you sure you want to delete "Zero"? This also permanently deletes every brew made with it, including any you marked as dialed in. This cannot be undone.',
      ),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy()
  })

  it("keeps the confirmation open with the server's refusal when a delete fails", async () => {
    const refusal = Object.assign(new Error('Grinder not found'), {
      data: { code: 'NOT_FOUND' },
    })
    const api = fakeApi({ remove: jest.fn(() => Promise.reject(refusal)) })
    await openEquipment(api)
    await fireEvent.press(
      screen.getByTestId(`${GEAR_ROW_TEST_ID_PREFIX}grinder-niche`),
    )
    await fireEvent.press(await screen.findByTestId(EQUIPMENT_DELETE_TEST_ID))
    await fireEvent.press(
      await screen.findByTestId(EQUIPMENT_CONFIRM_DELETE_TEST_ID),
    )

    expect(
      (await screen.findByTestId(EQUIPMENT_FORM_ERROR_TEST_ID)).props.children,
    ).toBe('Grinder not found')
    expect(screen.getByTestId(EQUIPMENT_CONFIRM_DELETE_TEST_ID)).toBeTruthy()
    expect(screen.queryByTestId(EQUIPMENT_LIST_TEST_ID)).toBeNull()
  })

  it('does not count the brews of gear it has just deleted', async () => {
    const api = fakeApi()
    await openEquipment(api)
    await fireEvent.press(
      screen.getByTestId(`${GEAR_ROW_TEST_ID_PREFIX}grinder-niche`),
    )
    await fireEvent.press(await screen.findByTestId(EQUIPMENT_DELETE_TEST_ID))
    await screen.findByRole('button', { name: 'Delete grinder and 3 brews' })

    await fireEvent.press(screen.getByTestId(EQUIPMENT_CONFIRM_DELETE_TEST_ID))
    await screen.findByTestId(EQUIPMENT_LIST_TEST_ID)

    expect(api.brewCount).toHaveBeenCalledTimes(1)
  })

  it('offers no Add until the Plan is known, and retries a failed Plan read', async () => {
    const plan = jest
      .fn<Promise<PlanId>, []>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue('pro')
    await openEquipment(fakeApi({ plan }))

    expect(await screen.findByText(ERROR_LOAD_PLAN)).toBeTruthy()
    expect(screen.queryByTestId(GEAR.grinder.addTestId)).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: TRY_AGAIN }))

    expect(await screen.findByTestId(GEAR.grinder.addTestId)).toBeTruthy()
    await showDevices()
    expect(screen.getByTestId(GEAR.device.addTestId)).toBeTruthy()
    expect(screen.queryByText(ERROR_LOAD_PLAN)).toBeNull()
  })

  it('warns without a number when the brew count cannot be read', async () => {
    const api = fakeApi({
      brewCount: jest.fn(() => Promise.reject(new Error('offline'))),
    })
    await openEquipment(api)
    await showDevices()

    await fireEvent.press(
      screen.getByTestId(`${GEAR_ROW_TEST_ID_PREFIX}device-linea`),
    )
    await fireEvent.press(await screen.findByTestId(EQUIPMENT_DELETE_TEST_ID))
    expect(
      await screen.findByText(
        'Are you sure you want to delete "Linea Mini"? This also permanently deletes every brew made with it, including any you marked as dialed in. This cannot be undone.',
      ),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy()
  })
})
