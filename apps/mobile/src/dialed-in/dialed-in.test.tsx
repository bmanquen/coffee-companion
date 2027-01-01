import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { router } from 'expo-router'
import { act } from 'react'
import { SignedInHome, renderApp } from '../test/render-app'
import { writeHostTreeArtifacts } from '../test/host-tree'
import {
  CLEAR_FILTERS_TEST_ID,
  DIALED_IN_ONLY_TEST_ID,
  LABEL_FILTER_COFFEE,
  NO_MATCHING_BREWS,
} from '../brew-filters/copy'
import {
  BREW_ROW_TEST_ID_PREFIX,
  COFFEE_DETAIL_TEST_ID,
  ERROR_LOAD_COFFEES,
} from '../coffees/copy'
import { idleCoffeesApi } from '../coffees/types'
import {
  LABEL_COFFEE,
  LABEL_DEVICE,
  SEALED_SHOT,
  SHOT_FORM_TEST_ID,
  SHOT_LIST_TEST_ID,
  SHOT_ROW_TEST_ID_PREFIX,
  TRY_AGAIN,
} from '../espresso/copy'
import { COLD_BREW, LABEL_BREW_METHOD } from '../method-brew/copy'
import { selectOptionTestId, selectTriggerTestId } from '../ui/fields'
import {
  DIALED_IN_REFERENCE_TEST_ID,
  DIALED_IN_TOGGLE_TEST_ID_PREFIX,
  ERROR_DIAL_IN,
} from './copy'
import type { BrewRow, CoffeeRow, CoffeesApi } from '../coffees/types'
import type { EspressoApi, ShotRow } from '../espresso/types'
import type { MethodBrewApi, MethodBrewRow } from '../method-brew/types'
import type { BrewCoffeeIdsApi, BrewFilters } from '../brew-filters/types'
import type { DialedInApi, DialedInMark } from './types'

const GUJI = 'coffee-guji'
const LINTONG = 'coffee-lintong'
const HUILA = 'coffee-huila'
const LINEA = 'device-linea'
const TODDY = 'device-toddy'

type Brew = Omit<BrewRow, 'isDialedIn'> & {
  brewingMethod: string
  coffeeId: string
  coffeeName: string
  deviceName: string | null
}

const BREWS: Array<Brew> = [
  {
    id: 'shot-a',
    brewingMethod: 'espresso',
    method: 'Espresso',
    createdAt: new Date('2026-11-20T12:00:00Z'),
    sealed: false,
    grindSetting: '12',
    dose: '18',
    output: '36',
    time: 28,
    coffeeId: GUJI,
    coffeeName: 'Ethiopia Guji',
    brewingDeviceId: LINEA,
    deviceName: 'Linea Mini',
  },
  {
    id: 'shot-b',
    brewingMethod: 'espresso',
    method: 'Espresso',
    createdAt: new Date('2026-11-21T12:00:00Z'),
    sealed: false,
    grindSetting: '11',
    dose: '18',
    output: '40',
    time: 30,
    coffeeId: GUJI,
    coffeeName: 'Ethiopia Guji',
    brewingDeviceId: LINEA,
    deviceName: 'Linea Mini',
  },
  {
    id: 'shot-sealed',
    brewingMethod: 'espresso',
    method: 'Espresso',
    createdAt: new Date('2026-11-01T12:00:00Z'),
    sealed: true,
    grindSetting: null,
    dose: null,
    output: null,
    time: null,
    coffeeId: LINTONG,
    coffeeName: 'Sumatra Lintong',
    brewingDeviceId: LINEA,
    deviceName: 'Linea Mini',
  },
  {
    id: 'cold-1',
    brewingMethod: 'coldBrew',
    method: 'Cold Brew',
    createdAt: new Date('2026-11-10T12:00:00Z'),
    sealed: false,
    grindSetting: '28',
    dose: '100',
    output: '1000',
    time: 1080,
    coffeeId: HUILA,
    coffeeName: 'Huila',
    brewingDeviceId: TODDY,
    deviceName: 'Toddy',
  },
  {
    id: 'cold-2',
    brewingMethod: 'coldBrew',
    method: 'Cold Brew',
    createdAt: new Date('2026-11-12T12:00:00Z'),
    sealed: false,
    grindSetting: '30',
    dose: '120',
    output: '1000',
    time: 960,
    coffeeId: HUILA,
    coffeeName: 'Huila',
    brewingDeviceId: TODDY,
    deviceName: 'Toddy',
  },
]

const COFFEE: CoffeeRow = {
  id: GUJI,
  name: 'Ethiopia Guji',
  notes: null,
  roasterId: null,
  roaster: { name: 'Sey' },
  roastLevelId: null,
  roastLevel: null,
  origins: [],
  varieties: [],
  isDialedIn: true,
}

function fakeServer(initial: Array<string> = ['shot-a', 'shot-sealed']) {
  const marks = new Map<string, string>()
  const keyOf = (brew: Brew) =>
    `${brew.coffeeId}|${brew.brewingMethod}|${brew.brewingDeviceId}`
  const byId = (id: string) => BREWS.find((brew) => brew.id === id)
  for (const id of initial) {
    const brew = byId(id)
    if (brew) marks.set(keyOf(brew), id)
  }
  const isDialedIn = (brew: Brew) => marks.get(keyOf(brew)) === brew.id
  const row = (brew: Brew) => {
    const { brewingMethod: _brewingMethod, ...rest } = brew
    return { ...rest, isDialedIn: isDialedIn(brew) }
  }

  const dialedIn: DialedInApi = {
    reference: jest.fn((key) => {
      const brew = BREWS.find(
        (each) =>
          each.coffeeId === key.coffeeId &&
          each.brewingMethod === key.brewingMethod &&
          each.brewingDeviceId === key.brewingDeviceId &&
          isDialedIn(each),
      )
      return Promise.resolve(
        brew ? { ...row(brew), deviceName: brew.deviceName ?? '' } : null,
      )
    }),
    set: jest.fn((mark: DialedInMark) => {
      const brew = byId(mark.brewId)
      if (!brew || brew.brewingMethod !== mark.brewingMethod) {
        return Promise.reject(new Error('Brew not found for this method'))
      }
      marks.set(keyOf(brew), brew.id)
      return Promise.resolve()
    }),
    unset: jest.fn((brewId: string) => {
      for (const [key, id] of marks) if (id === brewId) marks.delete(key)
      return Promise.resolve()
    }),
  }

  const shotRow = (brew: Brew): ShotRow => ({
    id: brew.id,
    coffeeId: brew.coffeeId,
    coffeeName: brew.coffeeName,
    roasterName: null,
    grinderId: 'grinder-ode',
    brewingDeviceId: brew.brewingDeviceId,
    roastDate: null,
    grindSetting: brew.grindSetting,
    dose: brew.dose,
    yield: brew.output,
    time: brew.time,
    sealed: brew.sealed,
    isDialedIn: isDialedIn(brew),
  })
  const matches = (brew: Brew, filters?: BrewFilters) =>
    (!filters?.coffeeId || brew.coffeeId === filters.coffeeId) &&
    (!filters?.dialedInOnly || isDialedIn(brew))
  const espressoBrews = BREWS.filter((b) => b.brewingMethod === 'espresso')
  const espresso: EspressoApi = {
    load: () =>
      Promise.resolve({
        coffees: [{ id: GUJI, name: 'Ethiopia Guji', label: 'Ethiopia Guji' }],
        grinders: [{ id: 'grinder-ode', name: 'Ode' }],
        devices: [{ id: LINEA, name: 'Linea Mini' }],
        shots: [],
      }),
    listShots: (_cursor, _signal, filters) => {
      const shown = espressoBrews.filter((b) => matches(b, filters))
      return Promise.resolve({
        items: shown.map(shotRow),
        total: shown.length,
        nextCursor: null,
      })
    },
    loadPrefill: () => Promise.resolve(null),
    create: () => Promise.resolve(),
  }

  const coldRow = (brew: Brew): MethodBrewRow => ({
    id: brew.id,
    coffeeName: brew.coffeeName,
    roasterName: null,
    methodName: '',
    brewingDeviceId: brew.brewingDeviceId,
    grindSetting: brew.grindSetting,
    dose: brew.dose,
    water: brew.output,
    time: brew.time,
    sealed: brew.sealed,
    isDialedIn: isDialedIn(brew),
  })
  const coldBrews = BREWS.filter((b) => b.brewingMethod === 'coldBrew')
  const coldBrew: MethodBrewApi = {
    list: (_offset, _signal, filters) => {
      const shown = coldBrews.filter((b) => matches(b, filters))
      return Promise.resolve({
        items: shown.map(coldRow),
        total: shown.length,
      })
    },
    catalog: () =>
      Promise.resolve({
        coffees: [{ id: HUILA, name: 'Huila', label: 'Huila' }],
        methods: [],
        grinders: [{ id: 'grinder-ode', name: 'Ode' }],
        devices: [{ id: TODDY, name: 'Toddy' }],
      }),
    latest: () => Promise.resolve(null),
    addMethod: () => Promise.reject(new Error('unused')),
    create: () => Promise.resolve(),
  }

  const coffees: CoffeesApi = {
    ...idleCoffeesApi,
    list: () =>
      Promise.resolve([
        { ...COFFEE, id: LINTONG, name: 'Sumatra Lintong', isDialedIn: false },
        { ...COFFEE, id: HUILA, name: 'Huila', isDialedIn: false },
        {
          ...COFFEE,
          isDialedIn: BREWS.some((b) => b.coffeeId === GUJI && isDialedIn(b)),
        },
      ]),
    listBrews: (coffeeId) =>
      Promise.resolve(
        BREWS.filter((brew) => brew.coffeeId === coffeeId).map(
          (brew): BrewRow => {
            const {
              coffeeId: _c,
              coffeeName: _n,
              deviceName: _d,
              ...rest
            } = row(brew)
            return rest
          },
        ),
      ),
  }

  const brewCoffeeIds: BrewCoffeeIdsApi = (method) =>
    Promise.resolve([
      ...new Set(
        BREWS.filter(
          (b) => b.brewingMethod === (method === 'coldbrew' ? 'coldBrew' : method),
        ).map((b) => b.coffeeId),
      ),
    ])

  return { dialedIn, espresso, coldBrew, coffees, brewCoffeeIds }
}

async function renderHome(
  server: ReturnType<typeof fakeServer>,
  initialUrl = '/',
) {
  return await renderApp(
    <SignedInHome
      name="Ada Lovelace"
      userId="user-ada"
      dialedIn={server.dialedIn}
      espresso={server.espresso}
      coldBrew={server.coldBrew}
      coffees={server.coffees}
      brewCoffeeIds={server.brewCoffeeIds}
    />,
    { initialUrl },
  )
}

const toggle = (brewId: string, scope: string) =>
  within(screen.getByTestId(scope)).getByTestId(
    `${DIALED_IN_TOGGLE_TEST_ID_PREFIX}${brewId}`,
  )
const marked = (brewId: string, scope: string) =>
  toggle(brewId, scope).props.accessibilityState?.selected === true

async function pick(label: string, optionId: string) {
  await fireEvent.press(screen.getByTestId(selectTriggerTestId(label)))
  await fireEvent.press(await screen.findByTestId(selectOptionTestId(optionId)))
}

describe('Dialed-in Brews', () => {
  it('filters the Brews tab to Dialed-in Brews, keeping a Sealed one as a Sealed row', async () => {
    const server = fakeServer(['shot-a', 'shot-sealed'])
    const view = await renderHome(server)
    await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`)

    await fireEvent.press(screen.getByTestId(DIALED_IN_ONLY_TEST_ID))

    await waitFor(() =>
      expect(
        screen.queryByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`),
      ).toBeNull(),
    )
    expect(marked('shot-a', SHOT_LIST_TEST_ID)).toBe(true)
    const sealed = screen.getByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-sealed`)
    expect(within(sealed).getByText(SEALED_SHOT)).toBeTruthy()
    expect(
      screen.queryByTestId(`${DIALED_IN_TOGGLE_TEST_ID_PREFIX}shot-sealed`),
    ).toBeNull()
    writeHostTreeArtifacts(view)
  })

  it("offers only the method's Coffees, filters by one, and resets on a method switch", async () => {
    const server = fakeServer(['shot-a'])
    await renderHome(server)
    await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`)

    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(LABEL_FILTER_COFFEE)),
    )
    expect(await screen.findByTestId(selectOptionTestId(LINTONG))).toBeTruthy()
    const guji = screen.getByTestId(selectOptionTestId(GUJI))
    expect(guji.props.accessibilityLabel).toBe('Ethiopia Guji · Sey')
    expect(within(guji).getByText('Ethiopia Guji')).toBeTruthy()
    expect(within(guji).getByText('Sey')).toBeTruthy()
    expect(screen.queryByTestId(selectOptionTestId(HUILA))).toBeNull()
    await fireEvent.press(screen.getByTestId(selectOptionTestId(GUJI)))
    await fireEvent.press(screen.getByTestId(DIALED_IN_ONLY_TEST_ID))

    await waitFor(() =>
      expect(
        screen.queryByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`),
      ).toBeNull(),
    )
    expect(screen.getByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-a`)).toBeTruthy()
    expect(
      screen.queryByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-sealed`),
    ).toBeNull()

    await pick(LABEL_BREW_METHOD, 'coldbrew')
    await screen.findByTestId(`${COLD_BREW.rowTestIdPrefix}cold-1`)
    expect(screen.getByTestId(`${COLD_BREW.rowTestIdPrefix}cold-2`)).toBeTruthy()
    expect(
      screen.getByTestId(DIALED_IN_ONLY_TEST_ID).props.accessibilityState
        ?.selected,
    ).toBe(false)

    await pick(LABEL_BREW_METHOD, 'espresso')
    expect(
      await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`),
    ).toBeTruthy()
  })

  it("says so when the Coffee options fail to load, and Try again loads them", async () => {
    const server = fakeServer(['shot-a'])
    const loadIds = server.brewCoffeeIds
    let calls = 0
    server.brewCoffeeIds = (method) => {
      calls += 1
      return calls === 1 ? Promise.reject(new Error('offline')) : loadIds(method)
    }
    await renderHome(server)

    expect(await screen.findByText(ERROR_LOAD_COFFEES)).toBeTruthy()
    await fireEvent.press(screen.getByText(TRY_AGAIN))

    await waitFor(() => expect(screen.queryByText(ERROR_LOAD_COFFEES)).toBeNull())
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(LABEL_FILTER_COFFEE)),
    )
    expect(await screen.findByTestId(selectOptionTestId(GUJI))).toBeTruthy()
  })

  it('marks a Shot from the Brews tab, replacing the Coffee and device’s current one', async () => {
    const server = fakeServer()
    await renderHome(server)
    await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`)
    expect(marked('shot-a', SHOT_LIST_TEST_ID)).toBe(true)
    expect(marked('shot-b', SHOT_LIST_TEST_ID)).toBe(false)
    expect(
      screen.queryByTestId(`${DIALED_IN_TOGGLE_TEST_ID_PREFIX}shot-sealed`),
    ).toBeNull()

    await fireEvent.press(toggle('shot-b', SHOT_LIST_TEST_ID))

    expect(server.dialedIn.set).toHaveBeenCalledWith({
      brewingMethod: 'espresso',
      brewingDeviceId: LINEA,
      brewId: 'shot-b',
    })
    await waitFor(() => expect(marked('shot-b', SHOT_LIST_TEST_ID)).toBe(true))
    expect(marked('shot-a', SHOT_LIST_TEST_ID)).toBe(false)
  })

  it('marks a Cold Brew under the Cold Brew method', async () => {
    const server = fakeServer()
    await renderHome(server)
    await pick(LABEL_BREW_METHOD, 'coldbrew')
    await screen.findByTestId(`${COLD_BREW.rowTestIdPrefix}cold-2`)

    await fireEvent.press(toggle('cold-2', COLD_BREW.listTestId))

    expect(server.dialedIn.set).toHaveBeenCalledWith({
      brewingMethod: 'coldBrew',
      brewingDeviceId: TODDY,
      brewId: 'cold-2',
    })
    await waitFor(() =>
      expect(marked('cold-2', COLD_BREW.listTestId)).toBe(true),
    )
  })

  it('drops a cleared Brew from Dialed-in only, and Clear filters brings the list back', async () => {
    const server = fakeServer(['shot-a'])
    await renderHome(server)
    await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`)
    await fireEvent.press(screen.getByTestId(DIALED_IN_ONLY_TEST_ID))
    await waitFor(() =>
      expect(
        screen.queryByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`),
      ).toBeNull(),
    )

    await fireEvent.press(toggle('shot-a', SHOT_LIST_TEST_ID))

    expect(server.dialedIn.unset).toHaveBeenCalledWith('shot-a')
    expect(await screen.findByText(NO_MATCHING_BREWS)).toBeTruthy()

    await fireEvent.press(screen.getByTestId(CLEAR_FILTERS_TEST_ID))
    expect(
      await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`),
    ).toBeTruthy()
    expect(marked('shot-a', SHOT_LIST_TEST_ID)).toBe(false)
  })

  it("marks and clears from a Coffee's Brews, with no mark on a Sealed one", async () => {
    const server = fakeServer([])
    await renderHome(server, `/coffees/${GUJI}`)
    await screen.findByTestId(COFFEE_DETAIL_TEST_ID)
    await screen.findByTestId(`${BREW_ROW_TEST_ID_PREFIX}shot-a`)

    await fireEvent.press(toggle('shot-a', COFFEE_DETAIL_TEST_ID))
    await waitFor(() =>
      expect(marked('shot-a', COFFEE_DETAIL_TEST_ID)).toBe(true),
    )
    expect(server.dialedIn.set).toHaveBeenCalledWith({
      brewingMethod: 'espresso',
      brewingDeviceId: LINEA,
      brewId: 'shot-a',
    })

    await fireEvent.press(toggle('shot-a', COFFEE_DETAIL_TEST_ID))
    await waitFor(() =>
      expect(marked('shot-a', COFFEE_DETAIL_TEST_ID)).toBe(false),
    )
    expect(server.dialedIn.unset).toHaveBeenCalledWith('shot-a')

    await act(() => router.replace(`/coffees/${LINTONG}`))
    await screen.findByTestId(`${BREW_ROW_TEST_ID_PREFIX}shot-sealed`)
    expect(
      screen.queryByTestId(`${DIALED_IN_TOGGLE_TEST_ID_PREFIX}shot-sealed`),
    ).toBeNull()
  })

  it('says so when a mark fails, and keeps the Brew as it was', async () => {
    const server = fakeServer()
    jest
      .mocked(server.dialedIn.set)
      .mockImplementationOnce(() => Promise.reject(new Error('offline')))
    await renderHome(server)
    await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`)

    await fireEvent.press(toggle('shot-b', SHOT_LIST_TEST_ID))

    const row = screen.getByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`)
    expect(await within(row).findByText(ERROR_DIAL_IN)).toBeTruthy()
    expect(marked('shot-b', SHOT_LIST_TEST_ID)).toBe(false)
    expect(marked('shot-a', SHOT_LIST_TEST_ID)).toBe(true)
  })

  it('says so when a mark fails without waiting for the lists to refetch', async () => {
    const server = fakeServer()
    await renderHome(server)
    await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`)
    jest
      .mocked(server.dialedIn.set)
      .mockImplementationOnce(() => Promise.reject(new Error('offline')))
    server.espresso.listShots = () => new Promise(() => {})

    await fireEvent.press(toggle('shot-b', SHOT_LIST_TEST_ID))

    const row = screen.getByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-b`)
    expect(await within(row).findByText(ERROR_DIAL_IN)).toBeTruthy()
  })

  it('shows the Dialed-in Shot for the chosen Coffee and device on Log Shot', async () => {
    const server = fakeServer()
    await renderHome(server, '/log-shot')
    await screen.findByTestId(SHOT_FORM_TEST_ID)
    expect(screen.queryByTestId(DIALED_IN_REFERENCE_TEST_ID)).toBeNull()

    await pick(LABEL_COFFEE, GUJI)
    await pick(LABEL_DEVICE, LINEA)

    const reference = await screen.findByTestId(DIALED_IN_REFERENCE_TEST_ID)
    expect(server.dialedIn.reference).toHaveBeenCalledWith(
      { coffeeId: GUJI, brewingMethod: 'espresso', brewingDeviceId: LINEA },
      expect.any(AbortSignal),
    )
    expect(within(reference).getByText('Dialed-in for Linea Mini')).toBeTruthy()
    expect(
      within(reference).getByText(
        'Grind 12 · Dose 18g · Yield 36g · Ratio 1:2 · Time 28s',
      ),
    ).toBeTruthy()
  })

  it('shows the Dialed-in Cold Brew on Log Cold Brew, keyed by the Cold Brew method', async () => {
    const server = fakeServer(['cold-1'])
    await renderHome(server, `/log-brew/${COLD_BREW.id}`)
    await screen.findByText(COLD_BREW.logHeading)
    await waitFor(() =>
      expect(
        screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)).props
          .accessibilityState?.disabled,
      ).toBeFalsy(),
    )

    await pick(LABEL_COFFEE, HUILA)
    await pick(LABEL_DEVICE, TODDY)

    const reference = await screen.findByTestId(DIALED_IN_REFERENCE_TEST_ID)
    expect(server.dialedIn.reference).toHaveBeenCalledWith(
      { coffeeId: HUILA, brewingMethod: 'coldBrew', brewingDeviceId: TODDY },
      expect.any(AbortSignal),
    )
    expect(within(reference).getByText('Dialed-in for Toddy')).toBeTruthy()
    expect(
      within(reference).getByText(
        'Grind 28 · Dose 100g · Water 1000g · Ratio 1:10 · Time 18h',
      ),
    ).toBeTruthy()
  })
})
