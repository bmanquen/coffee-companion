import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  NAME_MAX_LENGTH,
  NAME_TOO_LONG,
  NOTES_MAX_LENGTH,
  NOTES_TOO_LONG,
} from '@coffee-companion/api/lib/text-limits'
import { SignedInHome, openTab, renderApp } from '../test/render-app'
import { idleEspressoApi } from '../espresso/types'
import { writeHostTreeArtifacts } from '../test/host-tree'
import { dismissPicker, renderWithPicker } from '../test/render-picker'
import {
  fieldTestId,
  selectAddTestId,
  selectOptionTestId,
  selectSearchTestId,
  selectTriggerTestId,
  selectValueTestId,
} from '../ui/fields'
import { CoffeeForm } from './CoffeeForm'
import {
  ADD_COFFEE_TEST_ID,
  ADD_ORIGIN,
  COFFEE_FORM_ERROR_TEST_ID,
  COFFEE_FORM_SAVE_TEST_ID,
  COFFEE_FORM_TEST_ID,
  COFFEE_LIST_TEST_ID,
  COFFEE_ROW_TEST_ID_PREFIX,
  EDIT_COFFEE_TEST_ID,
  ENTER_A_NAME,
  ERROR_LOAD_REGIONS,
  LABEL_NAME,
  LABEL_NOTES,
  LABEL_ROASTER,
  LABEL_ROAST_LEVEL,
  SELECT_A_ROASTER,
  SELECT_A_ROAST_LEVEL,
  originLabel,
} from './copy'
import type { CoffeeLookups, CoffeeRow, CoffeesApi, Lookup } from './types'
import type { EspressoApi } from '../espresso/types'

const LOOKUPS: CoffeeLookups = {
  roaster: [
    { id: 'roaster-sey', name: 'Sey' },
    { id: 'roaster-onyx', name: 'Onyx' },
  ],
  roastLevel: [{ id: 'level-light', name: 'Light' }],
  country: [
    { id: 'country-ethiopia', name: 'Ethiopia' },
    { id: 'country-kenya', name: 'Kenya' },
  ],
  process: [{ id: 'process-washed', name: 'Washed' }],
}

const GUJI: CoffeeRow = {
  id: 'coffee-guji',
  name: 'Ethiopia Guji',
  notes: 'Bergamot',
  roasterId: 'roaster-sey',
  roaster: { name: 'Sey' },
  roastLevelId: 'level-light',
  roastLevel: { name: 'Light' },
  origins: [
    {
      countryId: 'country-ethiopia',
      country: { name: 'Ethiopia' },
      regionId: 'region-guji',
      region: { name: 'Guji' },
      processId: 'process-washed',
      process: { name: 'Washed' },
    },
  ],
  varieties: [],
  isDialedIn: false,
}

function fakeApi(overrides: Partial<CoffeesApi> = {}) {
  const api: CoffeesApi = {
    list: jest.fn(() => Promise.resolve([GUJI])),
    listBrews: () => Promise.resolve([]),
    lookups: () => Promise.resolve(LOOKUPS),
    regions: jest.fn((countryId: string) =>
      Promise.resolve(
        countryId === 'country-ethiopia'
          ? [{ id: 'region-guji', name: 'Guji' }]
          : [{ id: 'region-nyeri', name: 'Nyeri' }],
      ),
    ),
    addLookup: jest.fn((_kind, name: string) =>
      Promise.resolve({ id: `new-${name}`, name }),
    ),
    addRegion: jest.fn((_countryId, name: string) =>
      Promise.resolve({ id: `new-${name}`, name }),
    ),
    save: jest.fn(() => Promise.resolve()),
    ...overrides,
  }
  return api
}

async function renderHome(
  api: CoffeesApi,
  espresso: EspressoApi = idleEspressoApi,
) {
  const view = await renderApp(
    <SignedInHome
      name="Ada Lovelace"
      userId="user-ada"
      onSignOut={() => {}}
      coffees={api}
      espresso={espresso}
    />,
  )
  await openTab('/coffees')
  await screen.findByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI.id}`)
  return view
}

async function pick(label: string, optionId: string) {
  await fireEvent.press(screen.getByTestId(selectTriggerTestId(label)))
  await fireEvent.press(await screen.findByTestId(selectOptionTestId(optionId)))
}

describe('Add and edit a Coffee', () => {
  it('adds a Coffee, adding a roast level and region that are not listed yet', async () => {
    const api = fakeApi()
    const load = jest.fn(idleEspressoApi.load)
    const view = await renderHome(api, { ...idleEspressoApi, load })
    const loadsBefore = load.mock.calls.length

    await fireEvent.press(screen.getByTestId(ADD_COFFEE_TEST_ID))
    expect(
      (await screen.findByTestId(COFFEE_FORM_TEST_ID)).props
        .keyboardDismissMode,
    ).toBe('interactive')
    await fireEvent.changeText(
      screen.getByTestId(fieldTestId(LABEL_NAME)),
      '  Kenya Nyeri  ',
    )
    await pick(LABEL_ROASTER, 'roaster-onyx')

    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(LABEL_ROAST_LEVEL)),
    )
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId(LABEL_ROAST_LEVEL)),
      ' Medium-Light ',
    )
    await fireEvent.press(
      screen.getByTestId(selectAddTestId(LABEL_ROAST_LEVEL)),
    )
    expect(api.addLookup).toHaveBeenCalledWith('roastLevel', 'Medium-Light')
    expect(
      (await screen.findByTestId(selectValueTestId(LABEL_ROAST_LEVEL))).props
        .children,
    ).toBe('Medium-Light')

    await pick(originLabel(1, 'country'), 'country-kenya')
    expect(api.regions).toHaveBeenCalledWith('country-kenya')
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(originLabel(1, 'region'))),
    )
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId(originLabel(1, 'region'))),
      'Kirinyaga',
    )
    await fireEvent.press(
      screen.getByTestId(selectAddTestId(originLabel(1, 'region'))),
    )
    expect(api.addRegion).toHaveBeenCalledWith('country-kenya', 'Kirinyaga')
    await pick(originLabel(1, 'process'), 'process-washed')
    await fireEvent.changeText(
      screen.getByTestId(fieldTestId(LABEL_NOTES)),
      'Blackcurrant',
    )
    writeHostTreeArtifacts(view)

    const listsBefore = jest.mocked(api.list).mock.calls.length
    await fireEvent.press(screen.getByTestId(COFFEE_FORM_SAVE_TEST_ID))

    expect(api.save).toHaveBeenCalledWith({
      name: 'Kenya Nyeri',
      roasterId: 'roaster-onyx',
      roastLevelId: 'new-Medium-Light',
      notes: 'Blackcurrant',
      origins: [
        {
          countryId: 'country-kenya',
          regionId: 'new-Kirinyaga',
          processId: 'process-washed',
        },
      ],
    })
    expect(await screen.findByTestId(COFFEE_LIST_TEST_ID)).toBeTruthy()
    // The list and the Log Shot picker both show the new Coffee.
    await waitFor(() =>
      expect(jest.mocked(api.list).mock.calls.length).toBeGreaterThan(
        listsBefore,
      ),
    )
    await waitFor(() =>
      expect(load.mock.calls.length).toBeGreaterThan(loadsBefore),
    )
  })

  it('picks the listed name rather than adding one that differs only in case', async () => {
    const api = fakeApi()
    await renderHome(api)
    await fireEvent.press(screen.getByTestId(ADD_COFFEE_TEST_ID))

    await fireEvent.press(
      await screen.findByTestId(selectTriggerTestId(LABEL_ROASTER)),
    )
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId(LABEL_ROASTER)),
      ' SEY ',
    )

    expect(screen.queryByTestId(selectAddTestId(LABEL_ROASTER))).toBeNull()
    expect(screen.getByTestId(selectOptionTestId('roaster-sey'))).toBeTruthy()
  })

  it('adds a name once when Add is pressed twice before it re-renders', async () => {
    let finish: (item: { id: string; name: string }) => void = () => {}
    const addLookup = jest.fn(
      () => new Promise<{ id: string; name: string }>((r) => (finish = r)),
    )
    const api = fakeApi({ addLookup })
    await renderHome(api)
    await fireEvent.press(screen.getByTestId(ADD_COFFEE_TEST_ID))
    await fireEvent.press(
      await screen.findByTestId(selectTriggerTestId(LABEL_ROASTER)),
    )
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId(LABEL_ROASTER)),
      'Heart',
    )

    const addRow = screen.getByTestId(selectAddTestId(LABEL_ROASTER))
    // Both presses land before the busy render, as a fast double tap can.
    const click = { nativeEvent: {}, stopPropagation: () => {} }
    await act(() => {
      addRow.props.onClick(click)
      addRow.props.onClick(click)
    })
    await act(() => finish({ id: 'roaster-heart', name: 'Heart' }))

    expect(addLookup).toHaveBeenCalledTimes(1)
    expect(
      (await screen.findByTestId(selectValueTestId(LABEL_ROASTER))).props
        .children,
    ).toBe('Heart')
  })

  it('edits a Coffee starting from its current values', async () => {
    const api = fakeApi()
    await renderHome(api)
    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI.id}`),
    )
    await fireEvent.press(await screen.findByTestId(EDIT_COFFEE_TEST_ID))

    const name = await screen.findByTestId(fieldTestId(LABEL_NAME))
    expect(name.props.value).toBe('Ethiopia Guji')
    expect(name.props.maxLength).toBe(NAME_MAX_LENGTH)
    expect(screen.getByTestId(fieldTestId(LABEL_NOTES)).props.maxLength).toBe(
      NOTES_MAX_LENGTH,
    )
    expect(
      (await screen.findByTestId(selectValueTestId(originLabel(1, 'region'))))
        .props.children,
    ).toBe('Guji')
    await fireEvent.changeText(name, 'Ethiopia Guji Hambela')
    await fireEvent.changeText(screen.getByTestId(fieldTestId(LABEL_NOTES)), '')
    await fireEvent.press(screen.getByTestId(COFFEE_FORM_SAVE_TEST_ID))

    expect(api.save).toHaveBeenCalledWith({
      id: GUJI.id,
      name: 'Ethiopia Guji Hambela',
      roasterId: 'roaster-sey',
      roastLevelId: 'level-light',
      notes: null,
      origins: [
        {
          countryId: 'country-ethiopia',
          regionId: 'region-guji',
          processId: 'process-washed',
        },
      ],
    })
    expect(await screen.findByTestId(COFFEE_LIST_TEST_ID)).toBeTruthy()
  })

  it('asks to shorten a saved name and notes over the limit before saving an edit', async () => {
    const api = fakeApi({
      list: jest.fn(() =>
        Promise.resolve([
          { ...GUJI, name: 'N'.repeat(121), notes: 'x'.repeat(2001) },
        ]),
      ),
    })
    await renderHome(api)
    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI.id}`),
    )
    await fireEvent.press(await screen.findByTestId(EDIT_COFFEE_TEST_ID))
    const name = await screen.findByTestId(fieldTestId(LABEL_NAME))
    expect(name.props.maxLength).toBe(121)
    expect(screen.getByTestId(fieldTestId(LABEL_NOTES)).props.maxLength).toBe(
      2001,
    )
    await fireEvent.press(screen.getByTestId(COFFEE_FORM_SAVE_TEST_ID))

    expect(screen.getByText(NAME_TOO_LONG)).toBeTruthy()
    expect(screen.getByText(NOTES_TOO_LONG)).toBeTruthy()
    expect(api.save).not.toHaveBeenCalled()
  })

  it('clears the region when the country changes', async () => {
    const api = fakeApi()
    await renderHome(api)
    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI.id}`),
    )
    await fireEvent.press(await screen.findByTestId(EDIT_COFFEE_TEST_ID))
    await screen.findByTestId(selectValueTestId(originLabel(1, 'region')))

    await pick(originLabel(1, 'country'), 'country-kenya')
    await fireEvent.press(screen.getByTestId(COFFEE_FORM_SAVE_TEST_ID))

    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({
        origins: [
          {
            countryId: 'country-kenya',
            regionId: null,
            processId: 'process-washed',
          },
        ],
      }),
    )
  })

  it("asks again for a roaster and roast level the user can't see", async () => {
    // A legacy Coffee can point at another user's private lookup; getAll keeps
    // the id but hides the name.
    const legacy: CoffeeRow = { ...GUJI, roaster: null, roastLevel: null }
    const api = fakeApi({ list: jest.fn(() => Promise.resolve([legacy])) })
    await renderHome(api)
    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI.id}`),
    )
    await fireEvent.press(await screen.findByTestId(EDIT_COFFEE_TEST_ID))
    await screen.findByTestId(selectValueTestId(originLabel(1, 'region')))

    await fireEvent.press(screen.getByTestId(COFFEE_FORM_SAVE_TEST_ID))

    expect(screen.getByText(SELECT_A_ROASTER)).toBeTruthy()
    expect(screen.getByText(SELECT_A_ROAST_LEVEL)).toBeTruthy()
    expect(api.save).not.toHaveBeenCalled()
  })

  it('picks a country another origin uses rather than adding it again', async () => {
    const api = fakeApi()
    await renderHome(api)
    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI.id}`),
    )
    await fireEvent.press(await screen.findByTestId(EDIT_COFFEE_TEST_ID))
    await screen.findByTestId(selectValueTestId(originLabel(1, 'country')))
    await fireEvent.press(screen.getByText(ADD_ORIGIN))

    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(originLabel(2, 'country'))),
    )
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId(originLabel(2, 'country'))),
      'ethiopia',
    )

    // Origin 1 already has it, so it is neither offered nor added again.
    expect(
      screen.queryByTestId(selectAddTestId(originLabel(2, 'country'))),
    ).toBeNull()
    expect(
      screen.queryByTestId(selectOptionTestId('country-ethiopia')),
    ).toBeNull()
  })

  it("retries a country's regions that failed to load, and adds none meanwhile", async () => {
    let fail = true
    const api = fakeApi({
      regions: jest.fn(() =>
        fail
          ? Promise.reject(new Error('offline'))
          : Promise.resolve([{ id: 'region-nyeri', name: 'Nyeri' }]),
      ),
    })
    await renderHome(api)
    await fireEvent.press(screen.getByTestId(ADD_COFFEE_TEST_ID))
    await screen.findByTestId(selectTriggerTestId(originLabel(1, 'country')))
    await pick(originLabel(1, 'country'), 'country-kenya')

    expect(await screen.findByText(ERROR_LOAD_REGIONS)).toBeTruthy()
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(originLabel(1, 'region'))),
    )
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId(originLabel(1, 'region'))),
      'Nyeri',
    )
    expect(
      screen.queryByTestId(selectAddTestId(originLabel(1, 'region'))),
    ).toBeNull()
    await dismissPicker()

    fail = false
    await fireEvent.press(screen.getByText('Try again'))
    await pick(originLabel(1, 'region'), 'region-nyeri')
    expect(
      screen.getByTestId(selectValueTestId(originLabel(1, 'region'))).props
        .children,
    ).toBe('Nyeri')
  })

  it("offers no new region while the country's regions are still loading", async () => {
    // A read that lands after an add would drop the added region from the list.
    const api = fakeApi({ regions: jest.fn(() => new Promise(() => {})) })
    await renderHome(api)
    await fireEvent.press(screen.getByTestId(ADD_COFFEE_TEST_ID))
    await screen.findByTestId(selectTriggerTestId(originLabel(1, 'country')))
    await pick(originLabel(1, 'country'), 'country-kenya')

    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(originLabel(1, 'region'))),
    )
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId(originLabel(1, 'region'))),
      'Nyeri',
    )

    expect(
      screen.queryByTestId(selectAddTestId(originLabel(1, 'region'))),
    ).toBeNull()
  })

  it('keeps an added region when a region read begun before it lands after', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    let reads = 0
    let finishStale: (rows: Array<Lookup>) => void = () => {}
    const api = fakeApi({
      regions: jest.fn(() => {
        reads += 1
        // The first read answers; the refetch is the one still out.
        return reads === 1
          ? Promise.resolve([{ id: 'region-nyeri', name: 'Nyeri' }])
          : new Promise<Array<Lookup>>((r) => (finishStale = r))
      }),
    })
    const draft = {
      ...GUJI,
      origins: [
        { ...GUJI.origins[0], countryId: 'country-kenya', regionId: null },
      ],
    }
    try {
      await renderWithPicker(
        <QueryClientProvider client={client}>
          <CoffeeForm
            api={api}
            userId="user-ada"
            coffee={draft}
            onSaved={() => {}}
            onBack={() => {}}
          />
        </QueryClientProvider>,
      )
      await waitFor(() => expect(reads).toBe(1))
      await act(() => {
        void client.refetchQueries({ queryKey: ['coffee-regions'] })
      })

      const region = originLabel(1, 'region')
      await fireEvent.press(screen.getByTestId(selectTriggerTestId(region)))
      await fireEvent.changeText(
        screen.getByTestId(selectSearchTestId(region)),
        'Kirinyaga',
      )
      await fireEvent.press(screen.getByTestId(selectAddTestId(region)))
      await act(() => finishStale([{ id: 'region-nyeri', name: 'Nyeri' }]))

      expect(screen.getByTestId(selectValueTestId(region)).props.children).toBe(
        'Kirinyaga',
      )
    } finally {
      client.clear()
    }
  })

  it('keeps an added roaster when a pick-list read begun before it lands after', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    let reads = 0
    let finishStale: (rows: CoffeeLookups) => void = () => {}
    const api = fakeApi({
      lookups: jest.fn(() => {
        reads += 1
        // The first read answers; the refetch is the one still out.
        return reads === 1
          ? Promise.resolve(LOOKUPS)
          : new Promise<CoffeeLookups>((r) => (finishStale = r))
      }),
    })
    try {
      await renderWithPicker(
        <QueryClientProvider client={client}>
          <CoffeeForm
            api={api}
            userId="user-ada"
            coffee={null}
            onSaved={() => {}}
            onBack={() => {}}
          />
        </QueryClientProvider>,
      )
      await screen.findByTestId(selectTriggerTestId(LABEL_ROASTER))
      await waitFor(() => expect(reads).toBe(1))
      await act(() => {
        void client.refetchQueries({ queryKey: ['coffee-lookups'] })
      })

      await fireEvent.press(
        screen.getByTestId(selectTriggerTestId(LABEL_ROASTER)),
      )
      await fireEvent.changeText(
        screen.getByTestId(selectSearchTestId(LABEL_ROASTER)),
        'Proud Mary',
      )
      await fireEvent.press(screen.getByTestId(selectAddTestId(LABEL_ROASTER)))
      await act(() => finishStale(LOOKUPS))

      expect(
        screen.getByTestId(selectValueTestId(LABEL_ROASTER)).props.children,
      ).toBe('Proud Mary')
    } finally {
      client.clear()
    }
  })

  it('refreshes the Pour Over pick-lists after a save', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    })
    const pourOverCatalog = ['pour-over-catalog', 'user-ada']
    let catalogReads = 0
    await client.fetchQuery({
      queryKey: pourOverCatalog,
      queryFn: () => {
        catalogReads += 1
        return Promise.resolve({ coffees: [] })
      },
    })
    let readsAtSave = 0
    const onSaved = jest.fn(() => {
      readsAtSave = catalogReads
    })
    const api = fakeApi()
    try {
      await renderWithPicker(
        <QueryClientProvider client={client}>
          <CoffeeForm
            api={api}
            userId="user-ada"
            coffee={GUJI}
            onSaved={onSaved}
            onBack={() => {}}
          />
        </QueryClientProvider>,
      )
      await waitFor(() =>
        expect(
          screen.getByTestId(selectValueTestId(LABEL_ROASTER)).props.children,
        ).toBe('Sey'),
      )
      await fireEvent.press(screen.getByTestId(COFFEE_FORM_SAVE_TEST_ID))
      await waitFor(() => expect(onSaved).toHaveBeenCalled())

      expect(readsAtSave).toBe(2)
    } finally {
      client.clear()
    }
  })

  it('drops a Pour Over catalog read begun before the save', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    })
    const pourOverCatalog = ['pour-over-catalog', 'user-ada']
    let finishEarly: (value: { coffees: Array<string> }) => void = () => {}
    void client.prefetchQuery({
      queryKey: pourOverCatalog,
      queryFn: () =>
        new Promise<{ coffees: Array<string> }>((resolve) => {
          finishEarly = resolve
        }),
    })
    const onSaved = jest.fn()
    try {
      await renderWithPicker(
        <QueryClientProvider client={client}>
          <CoffeeForm
            api={fakeApi()}
            userId="user-ada"
            coffee={GUJI}
            onSaved={onSaved}
            onBack={() => {}}
          />
        </QueryClientProvider>,
      )
      await waitFor(() =>
        expect(
          screen.getByTestId(selectValueTestId(LABEL_ROASTER)).props.children,
        ).toBe('Sey'),
      )
      await fireEvent.press(screen.getByTestId(COFFEE_FORM_SAVE_TEST_ID))
      await waitFor(() => expect(onSaved).toHaveBeenCalled())
      finishEarly({ coffees: [] })

      const read = await client.fetchQuery({
        queryKey: pourOverCatalog,
        queryFn: () => Promise.resolve({ coffees: [GUJI.name] }),
        staleTime: 30_000,
      })
      expect(read.coffees).toEqual([GUJI.name])
    } finally {
      client.clear()
    }
  })

  it('says what is missing and saves nothing', async () => {
    const api = fakeApi()
    await renderHome(api)
    await fireEvent.press(screen.getByTestId(ADD_COFFEE_TEST_ID))
    await fireEvent.changeText(
      await screen.findByTestId(fieldTestId(LABEL_NAME)),
      '   ',
    )

    await fireEvent.press(screen.getByTestId(COFFEE_FORM_SAVE_TEST_ID))

    expect(screen.getByText(ENTER_A_NAME)).toBeTruthy()
    expect(screen.getByText(SELECT_A_ROASTER)).toBeTruthy()
    expect(screen.getByText(SELECT_A_ROAST_LEVEL)).toBeTruthy()
    expect(api.save).not.toHaveBeenCalled()
  })

  it("shows the server's refusal and keeps the form", async () => {
    const conflict = Object.assign(
      new Error('A coffee with this name already exists for this roaster'),
      { data: { code: 'CONFLICT' } },
    )
    const api = fakeApi({ save: jest.fn(() => Promise.reject(conflict)) })
    await renderHome(api)
    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI.id}`),
    )
    await fireEvent.press(await screen.findByTestId(EDIT_COFFEE_TEST_ID))
    await screen.findByTestId(selectValueTestId(LABEL_ROASTER))

    await fireEvent.press(screen.getByTestId(COFFEE_FORM_SAVE_TEST_ID))

    expect(
      (await screen.findByTestId(COFFEE_FORM_ERROR_TEST_ID)).props.children,
    ).toBe('A coffee with this name already exists for this roaster')
    expect(screen.getByTestId(COFFEE_FORM_TEST_ID)).toBeTruthy()
  })
})
