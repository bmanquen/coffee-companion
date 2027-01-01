import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { router } from 'expo-router'
import { BackHandler, Dimensions, StyleSheet } from 'react-native'
import { SignedInHome, openTab, renderApp } from '../test/render-app'
import { selectOptionTestId, selectTriggerTestId } from '../ui/fields'
import { COFFEE_ROW_TEST_ID_PREFIX, SEALED_BREW } from '../coffees/copy'
import {
  LOG_SHOT_TEST_ID,
  SHOT_ROW_TEST_ID_PREFIX,
  TRY_AGAIN,
} from '../espresso/copy'
import { LABEL_BREW_METHOD, POUR_OVER } from '../method-brew/copy'
import { idleCoffeesApi } from '../coffees/types'
import { idleEspressoApi } from '../espresso/types'
import { idleMethodBrewApi } from '../method-brew/types'
import { idleDialedInApi } from '../dialed-in/types'
import { BrewDetail } from './BrewDetail'
import {
  BREW_DETAIL_BACK_TEST_ID,
  BREW_DETAIL_TEST_ID,
  BREW_NOT_FOUND,
  ERROR_LOAD_BREW,
  LABEL_BREW_ENVIRONMENT,
  LABEL_DAYS_OFF_ROAST,
  LABEL_DEVICE,
  LABEL_DOSE,
  LABEL_GRIND,
  LABEL_GRINDER,
  LABEL_METHOD,
  LABEL_NOTES,
  LABEL_RATIO,
  LABEL_ROAST_DATE,
  LABEL_SHOT_TIME,
  LABEL_WATER,
  LABEL_WATER_TEMP,
  LABEL_YIELD,
  OPEN_BREW_TEST_ID_PREFIX,
} from './copy'
import type { CoffeeRow, CoffeesApi } from '../coffees/types'
import type { EspressoApi, ShotRow } from '../espresso/types'
import type { MethodBrewApi, MethodBrewRow } from '../method-brew/types'
import type { BrewDetail as Brew, BrewDetailApi } from './types'

const LOGGED = new Date(2026, 10, 20, 12)

function detail(overrides: Partial<Brew>): Brew {
  return {
    id: 'brew',
    method: 'Pour Over',
    coffeeName: 'Guji',
    roasterName: 'Sey',
    createdAt: LOGGED,
    brewedOn: '2026-11-20',
    sealed: false,
    isDialedIn: false,
    brewingDeviceId: 'device-v60',
    variant: null,
    grinder: null,
    brewingDevice: null,
    roastDate: null,
    grindSetting: null,
    dose: null,
    output: null,
    time: null,
    waterTemp: null,
    brewEnvironment: null,
    notes: null,
    ...overrides,
  }
}

const POUR_OVER_ROW: MethodBrewRow = {
  id: 'pour-1',
  coffeeName: 'Guji · Sey',
  roasterName: null,
  methodName: 'Hoffmann',
  brewingDeviceId: 'device-v60',
  grindSetting: '24',
  dose: '15',
  water: '250',
  time: 165,
  sealed: false,
  isDialedIn: false,
}

const POUR_OVER_DETAIL = detail({
  id: 'pour-1',
  variant: 'Hoffmann',
  grinder: { name: 'Comandante', brand: 'C40' },
  brewingDevice: { name: 'V60', brand: 'Hario' },
  roastDate: '2026-11-10',
  grindSetting: '24',
  dose: '15',
  output: '250',
  time: 165,
  waterTemp: 94,
  notes: 'Juicy, a little thin at the end',
})

const SHOT: ShotRow = {
  id: 'shot-1',
  coffeeId: 'coffee-guji',
  coffeeName: 'Guji · Sey',
  roasterName: null,
  grinderId: 'grinder-niche',
  brewingDeviceId: 'device-linea',
  roastDate: null,
  grindSetting: '12',
  dose: '18',
  yield: '36',
  time: 28,
  sealed: false,
  isDialedIn: false,
}

function brewsApi(...brews: Array<Brew>) {
  const get = jest.fn<
    ReturnType<BrewDetailApi['get']>,
    Parameters<BrewDetailApi['get']>
  >((_method, id) => {
    const found = brews.find((brew) => brew.id === id)
    return found
      ? Promise.resolve(found)
      : Promise.reject(new Error('Brew not found'))
  })
  return { api: { get }, get }
}

const pourOverApi: MethodBrewApi = {
  ...idleMethodBrewApi,
  list: () => Promise.resolve({ items: [POUR_OVER_ROW], total: 1 }),
}

const espressoApi: EspressoApi = {
  ...idleEspressoApi,
  load: () =>
    Promise.resolve({
      coffees: [{ id: 'coffee-guji', name: 'Guji' }],
      grinders: [],
      devices: [],
      shots: [SHOT],
    }),
  listShots: () =>
    Promise.resolve({ items: [SHOT], total: 1, nextCursor: null }),
}

async function renderHome(apis: {
  brews: BrewDetailApi
  coffees?: CoffeesApi
}) {
  await renderApp(
    <SignedInHome
      name="Ada Lovelace"
      userId="user-ada"
      espresso={espressoApi}
      pourOver={pourOverApi}
      {...apis}
    />,
  )
  await screen.findByTestId(LOG_SHOT_TEST_ID)
}

async function openPourOverList() {
  await fireEvent.press(
    screen.getByTestId(selectTriggerTestId(LABEL_BREW_METHOD)),
  )
  await fireEvent.press(
    await screen.findByTestId(selectOptionTestId('pourover')),
  )
  await screen.findByTestId(`${POUR_OVER.rowTestIdPrefix}${POUR_OVER_ROW.id}`)
}

function detailRow(label: string) {
  const screenTree = within(screen.getByTestId(BREW_DETAIL_TEST_ID))
  const value = screenTree.getByLabelText(new RegExp(`^${label}: `))
  return value.props.accessibilityLabel
}

describe('Brew detail', () => {
  it('opens a Pour Over brew from its list and shows every detail', async () => {
    const { api, get } = brewsApi(POUR_OVER_DETAIL)
    await renderHome({ brews: api })
    await openPourOverList()

    await fireEvent.press(
      screen.getByTestId(`${OPEN_BREW_TEST_ID_PREFIX}${POUR_OVER_ROW.id}`),
    )

    await screen.findByTestId(BREW_DETAIL_TEST_ID)
    expect(get).toHaveBeenCalledWith('pourover', 'pour-1', expect.anything())
    await screen.findByLabelText(/^Notes: /)
    expect(detailRow(LABEL_METHOD)).toBe('Method: Hoffmann')
    expect(detailRow(LABEL_GRINDER)).toBe('Grinder: Comandante (C40)')
    expect(detailRow(LABEL_GRIND)).toBe('Grind: 24')
    expect(detailRow(LABEL_DEVICE)).toBe('Device: V60 (Hario)')
    expect(detailRow(LABEL_DOSE)).toBe('Dose: 15g')
    expect(detailRow(LABEL_WATER)).toBe('Water: 250g')
    expect(detailRow(LABEL_RATIO)).toBe('Ratio: 1:16.67')
    expect(detailRow(POUR_OVER.timeLabel)).toBe('Brew Time: 2m 45s')
    expect(detailRow(LABEL_WATER_TEMP)).toBe('Water Temp: 94°C')
    expect(detailRow(LABEL_ROAST_DATE)).toBe('Roast Date: Nov 10, 2026')
    expect(detailRow(LABEL_DAYS_OFF_ROAST)).toBe('Days Off Roast: 10 days')
    expect(detailRow(LABEL_NOTES)).toBe(
      'Notes: Juicy, a little thin at the end',
    )
    expect(screen.queryByLabelText(/^Yield: /)).toBeNull()
    expect(screen.queryByLabelText(/^Brew Environment: /)).toBeNull()
  })

  it('opens an Espresso shot with its yield and shot time, leaving off what was not recorded', async () => {
    const { api, get } = brewsApi(
      detail({
        id: SHOT.id,
        method: 'Espresso',
        dose: '18',
        output: '36',
        time: 28,
        grindSetting: '12',
      }),
    )
    await renderHome({ brews: api })
    await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}${SHOT.id}`)

    await fireEvent.press(
      screen.getByTestId(`${OPEN_BREW_TEST_ID_PREFIX}${SHOT.id}`),
    )

    await screen.findByLabelText(/^Yield: /)
    expect(get).toHaveBeenCalledWith('espresso', SHOT.id, expect.anything())
    expect(detailRow(LABEL_YIELD)).toBe('Yield: 36g')
    expect(detailRow(LABEL_SHOT_TIME)).toBe('Time: 28s')
    expect(detailRow(LABEL_RATIO)).toBe('Ratio: 1:2')
    for (const missing of [
      LABEL_METHOD,
      LABEL_GRINDER,
      LABEL_DEVICE,
      LABEL_WATER,
      LABEL_WATER_TEMP,
      LABEL_ROAST_DATE,
      LABEL_DAYS_OFF_ROAST,
      LABEL_NOTES,
    ]) {
      expect(screen.queryByLabelText(new RegExp(`^${missing}: `))).toBeNull()
    }
  })

  it("opens a Cold Brew from a Coffee's Brews with its steep and environment", async () => {
    const coffee: CoffeeRow = {
      id: 'coffee-guji',
      name: 'Ethiopia Guji',
      notes: null,
      roasterId: null,
      roaster: null,
      roastLevelId: null,
      roastLevel: null,
      origins: [],
      varieties: [],
      isDialedIn: false,
    }
    const coffees: CoffeesApi = {
      ...idleCoffeesApi,
      list: () => Promise.resolve([coffee]),
      listBrews: () =>
        Promise.resolve([
          {
            id: 'cold-1',
            method: 'Cold Brew',
            createdAt: LOGGED,
            sealed: false,
            isDialedIn: false,
            brewingDeviceId: 'device-toddy',
            grindSetting: '30',
            dose: '100',
            output: '800',
            time: 1080,
          },
        ]),
    }
    const { api, get } = brewsApi(
      detail({
        id: 'cold-1',
        method: 'Cold Brew',
        dose: '100',
        output: '800',
        time: 1080,
        brewEnvironment: 'Fridge',
      }),
    )
    await renderHome({ brews: api, coffees })
    await openTab('/coffees')
    await fireEvent.press(
      await screen.findByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${coffee.id}`),
    )

    await fireEvent.press(
      await screen.findByTestId(`${OPEN_BREW_TEST_ID_PREFIX}cold-1`),
    )

    await screen.findByLabelText(/^Brew Environment: /)
    expect(get).toHaveBeenCalledWith('coldbrew', 'cold-1', expect.anything())
    expect(detailRow(LABEL_BREW_ENVIRONMENT)).toBe('Brew Environment: Fridge')
    expect(detailRow('Steep Time')).toBe('Steep Time: 18h')
    expect(detailRow(LABEL_WATER)).toBe('Water: 800g')
  })

  it('shows a Sealed brew as Sealed, without its settings', async () => {
    const { api } = brewsApi(
      detail({ id: 'pour-1', sealed: true, brewingDeviceId: null }),
    )
    await renderHome({ brews: api })
    await openPourOverList()

    await fireEvent.press(
      screen.getByTestId(`${OPEN_BREW_TEST_ID_PREFIX}${POUR_OVER_ROW.id}`),
    )

    const shown = within(await screen.findByTestId(BREW_DETAIL_TEST_ID))
    await shown.findByText(SEALED_BREW)
    expect(shown.queryByLabelText(/^Grinder: /)).toBeNull()
    expect(shown.queryByLabelText(/^Dose: /)).toBeNull()
  })

  it('offers a retry when the brew cannot be read', async () => {
    let fail = true
    const get = jest.fn<
      ReturnType<BrewDetailApi['get']>,
      Parameters<BrewDetailApi['get']>
    >(() =>
      fail
        ? Promise.reject(new Error('Network request failed'))
        : Promise.resolve(POUR_OVER_DETAIL),
    )
    await renderHome({ brews: { get } })
    await openPourOverList()
    await fireEvent.press(
      screen.getByTestId(`${OPEN_BREW_TEST_ID_PREFIX}${POUR_OVER_ROW.id}`),
    )

    await screen.findByText(ERROR_LOAD_BREW)
    fail = false
    await fireEvent.press(screen.getByText(TRY_AGAIN))

    await screen.findByLabelText(/^Notes: /)
  })

  it('reads a brew afresh each time it opens, so one Sealed since never shows its settings', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    })
    let current = POUR_OVER_DETAIL
    const api: BrewDetailApi = { get: () => Promise.resolve(current) }
    const open = () =>
      render(
        <QueryClientProvider client={client}>
          <BrewDetail
            api={api}
            dialedIn={idleDialedInApi}
            userId="user-ada"
            method="pourover"
            id={POUR_OVER_DETAIL.id}
            onBack={() => {}}
          />
        </QueryClientProvider>,
      )
    try {
      const first = await open()
      await screen.findByLabelText(/^Grinder: /)
      await first.unmount()

      current = { ...POUR_OVER_DETAIL, sealed: true, grinder: null }
      await open()

      expect(screen.queryByLabelText(/^Grinder: /)).toBeNull()
      await screen.findByText(SEALED_BREW)
      for (const settings of [/^Grinder: /, /^Dose: /, /^Notes: /]) {
        expect(screen.queryByLabelText(settings)).toBeNull()
      }
    } finally {
      client.clear()
    }
  })

  it('offers a retry when a refresh of a shown brew fails', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    })
    let fail = false
    const api: BrewDetailApi = {
      get: () =>
        fail
          ? Promise.reject(new Error('Network request failed'))
          : Promise.resolve(POUR_OVER_DETAIL),
    }
    try {
      await render(
        <QueryClientProvider client={client}>
          <BrewDetail
            api={api}
            dialedIn={idleDialedInApi}
            userId="user-ada"
            method="pourover"
            id={POUR_OVER_DETAIL.id}
            onBack={() => {}}
          />
        </QueryClientProvider>,
      )
      await screen.findByLabelText(/^Grinder: /)
      fail = true
      await act(() => client.invalidateQueries())

      await screen.findByText(ERROR_LOAD_BREW)
      fail = false
      await fireEvent.press(screen.getByText(TRY_AGAIN))

      await waitFor(() =>
        expect(screen.queryByText(ERROR_LOAD_BREW)).toBeNull(),
      )
      expect(screen.getByLabelText(/^Grinder: /)).toBeTruthy()
    } finally {
      client.clear()
    }
  })

  it('stops showing a brew that is gone when it refreshes', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    })
    let answer: 'brew' | 'gone' | 'offline' = 'brew'
    const api: BrewDetailApi = {
      get: () =>
        answer === 'gone'
          ? Promise.reject(
              Object.assign(new Error('Brew not found'), {
                data: { code: 'NOT_FOUND' },
              }),
            )
          : answer === 'offline'
            ? Promise.reject(new Error('Network request failed'))
            : Promise.resolve(POUR_OVER_DETAIL),
    }
    try {
      await render(
        <QueryClientProvider client={client}>
          <BrewDetail
            api={api}
            dialedIn={idleDialedInApi}
            userId="user-ada"
            method="pourover"
            id={POUR_OVER_DETAIL.id}
            onBack={() => {}}
          />
        </QueryClientProvider>,
      )
      await screen.findByLabelText(/^Grinder: /)
      answer = 'gone'
      await act(() => client.invalidateQueries())

      await screen.findByText(BREW_NOT_FOUND)
      expect(screen.queryByLabelText(/^Grinder: /)).toBeNull()
      expect(screen.queryByText(POUR_OVER_DETAIL.coffeeName)).toBeNull()

      answer = 'offline'
      await act(() => client.invalidateQueries())

      expect(screen.queryByLabelText(/^Grinder: /)).toBeNull()
      expect(screen.queryByText(POUR_OVER_DETAIL.coffeeName)).toBeNull()

      answer = 'brew'
      await act(() => client.invalidateQueries())

      await screen.findByLabelText(/^Grinder: /)
      expect(screen.queryByText(BREW_NOT_FOUND)).toBeNull()
    } finally {
      client.clear()
    }
  })

  it('drops a brew that is gone from the list it was opened from', async () => {
    let shots = [SHOT]
    const listShots = jest.fn(() =>
      Promise.resolve({ items: shots, total: shots.length, nextCursor: null }),
    )
    const brews: BrewDetailApi = {
      get: () =>
        Promise.reject(
          Object.assign(new Error('Brew not found'), {
            data: { code: 'NOT_FOUND' },
          }),
        ),
    }
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        espresso={{ ...espressoApi, listShots }}
        pourOver={pourOverApi}
        brews={brews}
      />,
    )
    const row = `${OPEN_BREW_TEST_ID_PREFIX}${SHOT.id}`
    await screen.findByTestId(row)
    shots = []
    await fireEvent.press(screen.getByTestId(row))

    await screen.findByText(BREW_NOT_FOUND)
    await fireEvent.press(screen.getByTestId(BREW_DETAIL_BACK_TEST_ID))

    await waitFor(() => expect(screen.queryByTestId(row)).toBeNull())
  })

  it('goes back to the list from the back button and from Android Back', async () => {
    const addListener = jest.spyOn(BackHandler, 'addEventListener')
    try {
      const { api } = brewsApi(POUR_OVER_DETAIL)
      await renderHome({ brews: api })
      await openPourOverList()
      const open = () =>
        fireEvent.press(
          screen.getByTestId(`${OPEN_BREW_TEST_ID_PREFIX}${POUR_OVER_ROW.id}`),
        )

      await open()
      await screen.findByTestId(BREW_DETAIL_TEST_ID)
      expect(
        within(screen.getByTestId(BREW_DETAIL_TEST_ID)).queryByTestId(
          BREW_DETAIL_BACK_TEST_ID,
        ),
      ).toBeNull()
      await fireEvent.press(screen.getByTestId(BREW_DETAIL_BACK_TEST_ID))
      expect(screen.queryByTestId(BREW_DETAIL_TEST_ID)).toBeNull()
      expect(
        screen.getByTestId(`${POUR_OVER.rowTestIdPrefix}${POUR_OVER_ROW.id}`),
      ).toBeTruthy()

      await open()
      await screen.findByTestId(BREW_DETAIL_TEST_ID)
      const backListener = addListener.mock.calls.at(-1)?.[1]
      let handled: boolean | null | undefined
      await act(() => {
        handled = backListener?.({ type: 'hardwareBackPress', timeStamp: 0 })
      })

      expect(handled).toBe(true)
      expect(screen.queryByTestId(BREW_DETAIL_TEST_ID)).toBeNull()
      expect(router.canGoBack()).toBe(false)
    } finally {
      addListener.mockRestore()
    }
  })
})

function openDetail(brew: Brew) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const method = brew.method === 'Espresso' ? 'espresso' : 'pourover'
  return render(
    <QueryClientProvider client={client}>
      <BrewDetail
        api={{ get: () => Promise.resolve(brew) }}
        dialedIn={idleDialedInApi}
        userId="user-ada"
        method={method}
        id={brew.id}
        onBack={() => {}}
      />
    </QueryClientProvider>,
  )
}

describe('Brew detail at its limits', () => {
  it('titles the brew by its coffee, with the roaster beneath and the date spelled out', async () => {
    await openDetail(POUR_OVER_DETAIL)

    expect(await screen.findByRole('header', { name: 'Guji' })).toBeTruthy()
    expect(screen.getByText('Sey')).toBeTruthy()
    expect(screen.getByText(/^Pour Over · Nov 20, 2026 · /)).toBeTruthy()
  })

  it('groups large weights, rolls a long shot into minutes, and puts the brand under the gear', async () => {
    await openDetail(
      detail({
        id: SHOT.id,
        method: 'Espresso',
        dose: '18.25',
        output: '1234.5',
        time: 125,
        brewingDevice: { name: 'Linea Micra', brand: 'La Marzocco' },
      }),
    )

    await screen.findByLabelText(/^Yield: /)
    expect(detailRow(LABEL_DOSE)).toBe('Dose: 18.25g')
    expect(detailRow(LABEL_YIELD)).toBe('Yield: 1,234.5g')
    expect(detailRow(LABEL_SHOT_TIME)).toBe('Time: 2m 5s')
    expect(detailRow(LABEL_DEVICE)).toBe('Device: Linea Micra (La Marzocco)')
    const device = within(screen.getByLabelText(/^Device: /))
    expect(device.getByText('Linea Micra')).toBeTruthy()
    expect(device.getByText('La Marzocco')).toBeTruthy()
  })

  it('leaves out Days Off Roast when the roast date is after the brew', async () => {
    await openDetail(detail({ roastDate: '2026-11-23' }))

    await screen.findByLabelText(/^Roast Date: /)
    expect(screen.queryByLabelText(/^Days Off Roast: /)).toBeNull()
  })

  it('counts Days Off Roast from the brew day, not the time zone it is read in', async () => {
    await openDetail(
      detail({ brewedOn: '2026-11-21', roastDate: '2026-11-21' }),
    )

    await screen.findByLabelText(/^Roast Date: /)
    expect(detailRow(LABEL_DAYS_OFF_ROAST)).toBe('Days Off Roast: 0 days')
  })

  it('lets the notes be selected and copied', async () => {
    await openDetail(POUR_OVER_DETAIL)

    const notes = await screen.findByText('Juicy, a little thin at the end')
    expect(notes.props.selectable).toBe(true)
  })

  it('stacks each label above its value and grows the icons at accessibility text sizes', async () => {
    const window = Dimensions.get('window')
    const rowDirection = () =>
      StyleSheet.flatten(screen.getByLabelText(/^Grinder: /).props.style)
        .flexDirection
    const iconSize = () =>
      screen.container.queryAll((node) => node.props.name === 'scope')[0]?.props
        .size
    try {
      await act(() => Dimensions.set({ window: { ...window, fontScale: 1 } }))
      const shown = await openDetail(POUR_OVER_DETAIL)
      await screen.findByLabelText(/^Grinder: /)
      expect(rowDirection()).toBe('row')
      expect(iconSize()).toBe(16)
      await shown.unmount()

      await act(() => Dimensions.set({ window: { ...window, fontScale: 2.5 } }))
      await openDetail(POUR_OVER_DETAIL)
      await screen.findByLabelText(/^Grinder: /)
      expect(rowDirection()).toBe('column')
      expect(iconSize()).toBe(40)
    } finally {
      await act(() => Dimensions.set({ window }))
    }
  })
})
