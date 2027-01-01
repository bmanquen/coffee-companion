import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { router } from 'expo-router'
import { BackHandler, Dimensions, StyleSheet } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SignedInHome, openTab, renderApp } from '../test/render-app'
import { writeHostTreeArtifacts } from '../test/host-tree'
import { clearLabel } from '../dialed-in/copy'
import { idleDialedInApi } from '../dialed-in/types'
import { CoffeeDetail } from './CoffeeDetail'
import { CoffeeList } from './CoffeeList'
import {
  BREW_ROW_TEST_ID_PREFIX,
  BREW_SUMMARY_TEST_ID,
  COFFEES_HEADING,
  COFFEE_DETAIL_BACK_TEST_ID,
  COFFEE_DETAIL_TEST_ID,
  COFFEE_LIST_TEST_ID,
  COFFEE_NOTES_MEASURE_TEST_ID,
  COFFEE_NOTES_TEST_ID,
  COFFEE_ROW_TEST_ID_PREFIX,
  COFFEE_SEARCH_TEST_ID,
  DIALED_IN,
  EDIT_COFFEE_TEST_ID,
  EMPTY_COFFEES,
  ERROR_LOAD_BREWS,
  ERROR_LOAD_COFFEES,
  NO_MATCHING_COFFEES,
  SEALED_BREW,
  SHOW_MORE,
} from './copy'
import { idleCoffeesApi } from './types'
import type { BrewRow, CoffeeRow, CoffeesApi } from './types'

const GUJI = 'coffee-guji'
const LINTONG = 'coffee-lintong'
const CERRADO = 'coffee-cerrado'

const place = (name: string) => ({ name })

const COFFEES: Array<CoffeeRow> = [
  {
    id: GUJI,
    name: 'Ethiopia Guji',
    notes: 'Bergamot and stone fruit',
    roasterId: null,
    roaster: place('Sey'),
    roastLevelId: null,
    roastLevel: place('Light'),
    origins: [
      {
        countryId: 'country-ethiopia',
        country: place('Ethiopia'),
        regionId: null,
        region: place('Guji'),
        processId: null,
        process: place('Washed'),
      },
    ],
    varieties: [place('Heirloom')],
    isDialedIn: true,
  },
  {
    id: LINTONG,
    name: 'Sumatra Lintong',
    notes: null,
    roasterId: null,
    roaster: null,
    roastLevelId: null,
    roastLevel: place('Dark'),
    origins: [
      {
        countryId: 'country-indonesia',
        country: place('Indonesia'),
        regionId: null,
        region: place('Lintong'),
        processId: null,
        process: place('Wet-Hulled'),
      },
    ],
    varieties: [place('Typica'), null],
    isDialedIn: false,
  },
  {
    id: CERRADO,
    name: 'Brazil Cerrado',
    notes: 'Chocolate',
    roasterId: null,
    roaster: place('Onyx'),
    roastLevelId: null,
    roastLevel: null,
    origins: [
      {
        countryId: 'country-brazil',
        country: place('Brazil'),
        regionId: null,
        region: place('Cerrado'),
        processId: null,
        process: place('Natural'),
      },
    ],
    varieties: [place('Bourbon')],
    isDialedIn: false,
  },
]

function brew(overrides: Partial<BrewRow>): BrewRow {
  return {
    id: 'brew',
    method: 'Espresso',
    createdAt: new Date('2026-11-20T12:00:00Z'),
    sealed: false,
    isDialedIn: false,
    brewingDeviceId: null,
    grindSetting: null,
    dose: null,
    output: null,
    time: null,
    ...overrides,
  }
}

// What the server sends for Sumatra Lintong on Free: a Sealed Shot with its
// settings blanked, and a readable Pour Over.
const LINTONG_BREWS: Array<BrewRow> = [
  brew({
    id: 'pour-1',
    method: 'Pour Over',
    createdAt: new Date('2026-11-25T12:00:00Z'),
    grindSetting: '24',
    dose: '15',
    output: '250',
    time: 165,
  }),
  // Sealed, yet still its Coffee's dial-in, as the seeded Free library has it.
  brew({
    id: 'shot-sealed',
    method: 'Espresso',
    sealed: true,
    isDialedIn: true,
  }),
  brew({
    id: 'cold-1',
    method: 'Cold Brew',
    createdAt: new Date('2026-11-10T12:00:00Z'),
    brewingDeviceId: 'device-toddy',
    dose: '100',
    output: '1000',
    time: 1080,
    isDialedIn: true,
  }),
  brew({
    id: 'cold-0',
    method: 'Cold Brew',
    createdAt: new Date('2026-11-09T12:00:00Z'),
    time: 0,
  }),
]

function fakeApi(overrides: Partial<CoffeesApi> = {}) {
  const listBrews = jest.fn((coffeeId: string) =>
    Promise.resolve(coffeeId === LINTONG ? LINTONG_BREWS : []),
  )
  const api: CoffeesApi = {
    ...idleCoffeesApi,
    list: () => Promise.resolve(COFFEES),
    listBrews,
    ...overrides,
  }
  return { api, listBrews }
}

async function renderHome(api: CoffeesApi) {
  return await renderApp(
    <SignedInHome
      name="Ada Lovelace"
      userId="user-ada"
      onSignOut={() => {}}
      coffees={api}
    />,
  )
}

async function openCoffeesTab() {
  await openTab('/coffees')
  await screen.findByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI}`)
}

function visibleCoffeeIds() {
  return screen
    .queryAllByTestId(new RegExp(`^${COFFEE_ROW_TEST_ID_PREFIX}`))
    .map((row) =>
      String(row.props.testID).slice(COFFEE_ROW_TEST_ID_PREFIX.length),
    )
}

describe('Coffees', () => {
  it('lists every Coffee with its roaster and origin', async () => {
    await renderHome(fakeApi().api)
    await openCoffeesTab()

    expect(visibleCoffeeIds()).toEqual([GUJI, LINTONG, CERRADO])
    const guji = screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI}`)
    expect(within(guji).getByText('Ethiopia Guji').props.numberOfLines).toBe(2)
    expect(within(guji).getByText('Sey').props.numberOfLines).toBe(1)
    expect(within(guji).getByText('Ethiopia, Guji')).toBeTruthy()
  })

  it('puts Add Coffee under the title at accessibility text sizes', async () => {
    const window = Dimensions.get('window')
    const titleRowDirection = () =>
      StyleSheet.flatten(
        screen.getByRole('header', { name: COFFEES_HEADING }).parent?.props
          .style,
      ).flexDirection
    try {
      await act(() => Dimensions.set({ window: { ...window, fontScale: 1 } }))
      const shown = await renderHome(fakeApi().api)
      await openCoffeesTab()
      expect(titleRowDirection()).toBe('row')
      await shown.unmount()

      await act(() => Dimensions.set({ window: { ...window, fontScale: 2.5 } }))
      await renderHome(fakeApi().api)
      await openCoffeesTab()
      expect(titleRowDirection()).toBe('column')
    } finally {
      await act(() => Dimensions.set({ window }))
    }
  })

  it.each([
    ['name', 'guji', [GUJI]],
    ['roaster', 'ONYX', [CERRADO]],
    ['roast level', 'dark', [LINTONG]],
    ['country', 'indonesia', [LINTONG]],
    ['region', 'cerrado', [CERRADO]],
    ['process', 'wet-hulled', [LINTONG]],
    ['variety', 'bourbon', [CERRADO]],
    ['notes', 'bergamot', [GUJI]],
    ['a term two Coffees share', 'IA', [GUJI, LINTONG]],
  ])('searches by %s', async (_field, query, expected) => {
    await renderHome(fakeApi().api)
    await openCoffeesTab()

    await fireEvent.changeText(screen.getByTestId(COFFEE_SEARCH_TEST_ID), query)

    expect(visibleCoffeeIds()).toEqual(expected)
  })

  it("never matches a Coffee's Brews, so Sealed settings cannot surface it", async () => {
    const { api, listBrews } = fakeApi()
    await renderHome(api)
    await openCoffeesTab()

    // "24" is the Pour Over's grind on Sumatra Lintong; Brews are not searched.
    await fireEvent.changeText(screen.getByTestId(COFFEE_SEARCH_TEST_ID), '24')

    expect(visibleCoffeeIds()).toEqual([])
    expect(screen.getByText(NO_MATCHING_COFFEES)).toBeTruthy()
    expect(listBrews).not.toHaveBeenCalled()

    await fireEvent.changeText(screen.getByTestId(COFFEE_SEARCH_TEST_ID), '  ')
    expect(visibleCoffeeIds()).toEqual([GUJI, LINTONG, CERRADO])
  })

  it('says so when there are no Coffees', async () => {
    await renderHome(fakeApi({ list: () => Promise.resolve([]) }).api)
    await openTab('/coffees')

    expect(await screen.findByText(EMPTY_COFFEES)).toBeTruthy()
    expect(screen.queryByTestId(COFFEE_SEARCH_TEST_ID)).toBeNull()
  })

  it('opens a Coffee with its details and Brews, Sealed ones withheld', async () => {
    const { api, listBrews } = fakeApi()
    const view = await renderHome(api)
    await openCoffeesTab()

    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${LINTONG}`),
    )

    const detail = await screen.findByTestId(COFFEE_DETAIL_TEST_ID)
    expect(listBrews).toHaveBeenCalledWith(LINTONG, expect.any(AbortSignal))
    expect(within(detail).getByText('Dark')).toBeTruthy()
    expect(
      within(detail).getByText('Indonesia, Lintong, Wet-Hulled'),
    ).toBeTruthy()
    expect(within(detail).getByText('Typica')).toBeTruthy()

    await screen.findByTestId(`${BREW_ROW_TEST_ID_PREFIX}pour-1`)
    const summaries = screen
      .getAllByTestId(BREW_SUMMARY_TEST_ID)
      .map((node) => node.props.children)
    expect(summaries).toEqual([
      'Grind 24 · Dose 15g · Water 250g · Ratio 1:16.67 · Time 2m 45s',
      SEALED_BREW,
      'Dose 100g · Water 1000g · Ratio 1:10 · Time 18h',
      // Cold Brew reads in hours and minutes, as on web.
      'Time 0m',
    ])
    // As on web, a Sealed row keeps its method and date but no Dialed-in mark.
    const sealed = screen.getByTestId(`${BREW_ROW_TEST_ID_PREFIX}shot-sealed`)
    expect(within(sealed).getByText(/^Espresso · /)).toBeTruthy()
    expect(within(sealed).queryByText(DIALED_IN)).toBeNull()
    const cold = screen.getByTestId(`${BREW_ROW_TEST_ID_PREFIX}cold-1`)
    expect(within(cold).getByText(/^Cold Brew · /)).toBeTruthy()
    expect(
      within(cold).getByRole('button', { name: clearLabel('Sumatra Lintong') })
        .props.accessibilityState,
    ).toMatchObject({ selected: true })
    writeHostTreeArtifacts(view)
    expect(
      within(screen.getByTestId(COFFEE_DETAIL_TEST_ID)).queryByTestId(
        COFFEE_DETAIL_BACK_TEST_ID,
      ),
    ).toBeNull()
    expect(screen.getByTestId(EDIT_COFFEE_TEST_ID)).toBeTruthy()
    expect(
      within(screen.getByTestId(COFFEE_DETAIL_TEST_ID)).queryByTestId(
        EDIT_COFFEE_TEST_ID,
      ),
    ).toBeNull()

    await fireEvent.press(screen.getByTestId(COFFEE_DETAIL_BACK_TEST_ID))
    expect(await screen.findByTestId(COFFEE_LIST_TEST_ID)).toBeTruthy()
    expect(screen.queryByTestId(COFFEE_DETAIL_TEST_ID)).toBeNull()
  })

  it('keeps the search when coming back from a Coffee', async () => {
    await renderHome(fakeApi().api)
    await openCoffeesTab()
    await fireEvent.changeText(
      screen.getByTestId(COFFEE_SEARCH_TEST_ID),
      'wet-hulled',
    )

    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${LINTONG}`),
    )
    await fireEvent.press(await screen.findByTestId(COFFEE_DETAIL_BACK_TEST_ID))

    await screen.findByTestId(COFFEE_LIST_TEST_ID)
    expect(screen.getByTestId(COFFEE_SEARCH_TEST_ID).props.value).toBe(
      'wet-hulled',
    )
    expect(visibleCoffeeIds()).toEqual([LINTONG])
  })

  it('returns to the list on Android hardware back', async () => {
    const addListener = jest.spyOn(BackHandler, 'addEventListener')
    try {
      await renderHome(fakeApi().api)
      await openCoffeesTab()
      await fireEvent.press(
        screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${LINTONG}`),
      )
      await screen.findByTestId(COFFEE_DETAIL_TEST_ID)
      const backListener = addListener.mock.calls.at(-1)?.[1]

      let handled: boolean | null | undefined
      await act(() => {
        handled = backListener?.({ type: 'hardwareBackPress', timeStamp: 0 })
      })

      expect(handled).toBe(true)
      expect(await screen.findByTestId(COFFEE_LIST_TEST_ID)).toBeTruthy()
      expect(screen.queryByTestId(COFFEE_DETAIL_TEST_ID)).toBeNull()
    } finally {
      addListener.mockRestore()
    }
  })

  it("retries a Coffee's Brews that failed to load", async () => {
    let fail = true
    const { api } = fakeApi({
      listBrews: () =>
        fail
          ? Promise.reject(new Error('offline'))
          : Promise.resolve(LINTONG_BREWS),
    })
    await renderHome(api)
    await openCoffeesTab()
    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${LINTONG}`),
    )

    expect(await screen.findByText(ERROR_LOAD_BREWS)).toBeTruthy()
    fail = false
    await fireEvent.press(screen.getByText('Try again'))

    await waitFor(() =>
      expect(
        screen.getByTestId(`${BREW_ROW_TEST_ID_PREFIX}pour-1`),
      ).toBeTruthy(),
    )
  })

  it('switches back to the Espresso list', async () => {
    await renderHome(fakeApi().api)
    await openCoffeesTab()

    await openTab('/')

    expect(screen).toHavePathname('/')
  })

  it('reads the Brews again each time a Coffee opens', async () => {
    // Production cache settings: test clients drop queries on unmount.
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: 30_000, retry: false } },
    })
    let brews = LINTONG_BREWS.slice(1)
    const { api } = fakeApi({ listBrews: () => Promise.resolve(brews) })
    const lintong = COFFEES[1]
    const detail = () => (
      <QueryClientProvider client={client}>
        <CoffeeDetail
          dialedIn={idleDialedInApi}
          api={api}
          userId="user-ada"
          coffee={lintong}
          onBack={() => {}}
          onEdit={() => {}}
          onOpenBrew={() => {}}
        />
      </QueryClientProvider>
    )
    try {
      const first = await render(detail())
      await screen.findByTestId(`${BREW_ROW_TEST_ID_PREFIX}shot-sealed`)
      await first.unmount()

      // A Brew logged on another tab before the Coffee is opened again.
      brews = LINTONG_BREWS
      await render(detail())

      expect(
        await screen.findByTestId(`${BREW_ROW_TEST_ID_PREFIX}pour-1`),
      ).toBeTruthy()
    } finally {
      client.clear()
    }
  })

  // Production cache settings: test clients drop queries on unmount.
  function productionClient(staleTime = 30_000) {
    return new QueryClient({
      defaultOptions: { queries: { staleTime, retry: false } },
    })
  }

  it('reads the Brews again when a screen opened over the Coffee closes', async () => {
    let brews: Array<BrewRow> = []
    const { api } = fakeApi({ listBrews: () => Promise.resolve(brews) })
    await renderHome(api)
    await openCoffeesTab()
    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI}`),
    )
    await screen.findByTestId(COFFEE_DETAIL_TEST_ID)

    await act(() => router.push('/log-brew/pourover'))
    brews = [brew({ id: 'pour-new', method: 'Pour Over' })]
    await act(() => router.back())

    expect(
      await screen.findByTestId(`${BREW_ROW_TEST_ID_PREFIX}pour-new`),
    ).toBeTruthy()
  })

  it('starts a new Brews read when a screen closes over an unfinished one', async () => {
    let finishFirst: (rows: Array<BrewRow>) => void = () => {}
    const listBrews = jest
      .fn<Promise<Array<BrewRow>>, [string, AbortSignal?]>()
      .mockImplementationOnce(
        () => new Promise((resolve) => (finishFirst = resolve)),
      )
      .mockResolvedValue([brew({ id: 'pour-new', method: 'Pour Over' })])
    await renderHome(fakeApi({ listBrews }).api)
    await openCoffeesTab()
    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI}`),
    )
    await screen.findByTestId(COFFEE_DETAIL_TEST_ID)

    await act(() => router.push('/log-brew/pourover'))
    await act(() => router.back())
    await act(() => finishFirst([]))

    expect(
      await screen.findByTestId(`${BREW_ROW_TEST_ID_PREFIX}pour-new`),
    ).toBeTruthy()
  })

  it('does not reuse a Brews read begun before the Coffee closed', async () => {
    const client = productionClient()
    const reads: Array<AbortSignal | undefined> = []
    const { api } = fakeApi({
      listBrews: (_coffeeId, signal) => {
        reads.push(signal)
        // The first read never answers, as on a stalled network.
        return reads.length === 1
          ? new Promise(() => {})
          : Promise.resolve(LINTONG_BREWS)
      },
    })
    const detail = () => (
      <QueryClientProvider client={client}>
        <CoffeeDetail
          dialedIn={idleDialedInApi}
          api={api}
          userId="user-ada"
          coffee={COFFEES[1]}
          onBack={() => {}}
          onEdit={() => {}}
          onOpenBrew={() => {}}
        />
      </QueryClientProvider>
    )
    try {
      const first = await render(detail())
      await first.unmount()
      await render(detail())

      expect(
        await screen.findByTestId(`${BREW_ROW_TEST_ID_PREFIX}pour-1`),
      ).toBeTruthy()
      expect(reads[0]?.aborted).toBe(true)
    } finally {
      client.clear()
    }
  })

  it('shows a failed Brews refresh beside the Brews already read', async () => {
    const client = productionClient()
    let fail = false
    const { api } = fakeApi({
      listBrews: () =>
        fail
          ? Promise.reject(new Error('offline'))
          : Promise.resolve(LINTONG_BREWS),
    })
    const detail = () => (
      <QueryClientProvider client={client}>
        <CoffeeDetail
          dialedIn={idleDialedInApi}
          api={api}
          userId="user-ada"
          coffee={COFFEES[1]}
          onBack={() => {}}
          onEdit={() => {}}
          onOpenBrew={() => {}}
        />
      </QueryClientProvider>
    )
    try {
      const first = await render(detail())
      await screen.findByTestId(`${BREW_ROW_TEST_ID_PREFIX}pour-1`)
      await first.unmount()

      fail = true
      await render(detail())

      expect(await screen.findByText(ERROR_LOAD_BREWS)).toBeTruthy()
      expect(screen.getByText('Try again')).toBeTruthy()
      expect(
        screen.getByTestId(`${BREW_ROW_TEST_ID_PREFIX}pour-1`),
      ).toBeTruthy()
    } finally {
      client.clear()
    }
  })

  it('shows long Coffee notes in four lines until Show more reveals them', async () => {
    const notes = 'Bergamot and stone fruit. '.repeat(70)
    const client = productionClient(0)
    const detail = (coffee: CoffeeRow) => (
      <QueryClientProvider client={client}>
        <CoffeeDetail
          dialedIn={idleDialedInApi}
          api={fakeApi().api}
          userId="user-ada"
          coffee={coffee}
          onBack={() => {}}
          onEdit={() => {}}
          onOpenBrew={() => {}}
        />
      </QueryClientProvider>
    )
    const measurer = () =>
      screen.getByTestId(COFFEE_NOTES_MEASURE_TEST_ID, {
        includeHiddenElements: true,
      })
    const measured = async (lines: number) =>
      await fireEvent(measurer(), 'textLayout', {
        nativeEvent: { lines: Array(lines).fill({ text: 'line' }) },
      })
    try {
      const short = await render(detail(COFFEES[0]))
      await measured(4)
      expect(screen.getByTestId(COFFEE_NOTES_TEST_ID).props.numberOfLines).toBe(
        4,
      )
      expect(screen.getByTestId(COFFEE_NOTES_TEST_ID).props.selectable).toBe(
        true,
      )
      expect(screen.queryByRole('button', { name: SHOW_MORE })).toBeNull()
      await short.unmount()

      await render(detail({ ...COFFEES[0], notes }))
      const shown = () => screen.getByTestId(COFFEE_NOTES_TEST_ID)
      expect(shown().props.children).toBe(notes)
      expect(measurer().props.importantForAccessibility).toBe(
        'no-hide-descendants',
      )
      await measured(30)
      expect(shown().props.numberOfLines).toBe(4)
      expect(shown().props.selectable).toBe(false)

      await fireEvent.press(screen.getByRole('button', { name: SHOW_MORE }))
      expect(shown().props.numberOfLines).toBeUndefined()
      expect(shown().props.selectable).toBe(true)
      expect(shown().props.children).toBe(notes)
      expect(screen.queryByRole('button', { name: SHOW_MORE })).toBeNull()
    } finally {
      client.clear()
    }
  })

  it('shows a failed Coffees refresh beside the Coffees already read', async () => {
    const client = productionClient(0)
    let fail = false
    const { api } = fakeApi({
      list: () =>
        fail ? Promise.reject(new Error('offline')) : Promise.resolve(COFFEES),
    })
    const list = () => (
      <QueryClientProvider client={client}>
        <CoffeeList
          api={api}
          userId="user-ada"
          search=""
          onSearch={() => {}}
          onOpen={() => {}}
          onAdd={() => {}}
        />
      </QueryClientProvider>
    )
    try {
      const first = await render(list())
      await screen.findByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI}`)
      await first.unmount()

      fail = true
      await render(list())

      expect(await screen.findByText(ERROR_LOAD_COFFEES)).toBeTruthy()
      expect(screen.getByText('Try again')).toBeTruthy()
      expect(
        screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI}`),
      ).toBeTruthy()
    } finally {
      client.clear()
    }
  })
})
