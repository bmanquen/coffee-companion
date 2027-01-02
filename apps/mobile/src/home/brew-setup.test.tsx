import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { ADD_A_COFFEE } from '@coffee-companion/brew-display'
import { COFFEE_FORM_TEST_ID } from '../coffees/copy'
import {
  EMPTY_SHOTS,
  LABEL_COFFEE,
  LOG_SHOT_TEST_ID,
  SHOT_FORM_TEST_ID,
  SHOT_LIST_TEST_ID,
  TRY_AGAIN,
} from '../espresso/copy'
import {
  EQUIPMENT_FORM_TEST_ID,
  EQUIPMENT_SAVE_TEST_ID,
  LABEL_BRAND,
  LABEL_NAME,
  LABEL_TYPE,
} from '../equipment/copy'
import { EquipmentForm } from '../equipment/EquipmentForm'
import {
  ERROR_LOAD_BREW_FORM,
  LABEL_BREW_METHOD,
  POUR_OVER,
} from '../method-brew/copy'
import { idleMethodBrewApi } from '../method-brew/types'
import { SignedInHome, renderApp } from '../test/render-app'
import {
  fieldTestId,
  selectAddTestId,
  selectOptionTestId,
  selectTriggerTestId,
  selectValueTestId,
} from '../ui/fields'
import {
  BREW_SETUP_STEP_TEST_ID_PREFIX,
  BREW_SETUP_TEST_ID,
} from './brew-setup'
import type { EquipmentApi, GearSave } from '../equipment/types'
import type { EspressoApi, NamedOption } from '../espresso/types'
import type { MethodBrewApi, MethodBrewCatalog } from '../method-brew/types'

const WINDOW_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
}

const COFFEE = { id: 'coffee-guji', name: 'Ethiopia Guji' }
const TYPES = [
  { id: 'type-espresso', name: 'Espresso' },
  { id: 'type-pour-over', name: 'Pour Over' },
]

function account({
  coffees = [],
  grinders = [],
}: {
  coffees?: Array<NamedOption>
  grinders?: Array<NamedOption>
}) {
  const devices: Array<NamedOption> = []
  const saved: Array<GearSave> = []
  const espresso: EspressoApi = {
    load: () =>
      Promise.resolve({
        coffees,
        grinders: [...grinders],
        devices: [...devices],
        shots: [],
      }),
    listShots: () => Promise.resolve({ items: [], total: 0, nextCursor: null }),
    loadPrefill: () => Promise.resolve(null),
    create: () => Promise.resolve(),
  }
  const equipment: EquipmentApi = {
    list: () =>
      Promise.resolve({
        grinders: grinders.map((g) => ({ ...g, brand: 'Brand' })),
        devices: [],
      }),
    plan: () => Promise.resolve('free'),
    deviceTypes: () => Promise.resolve(TYPES),
    addDeviceType: (name) => Promise.resolve({ id: `type-${name}`, name }),
    save: (gear) => {
      saved.push(gear)
      const added = { id: `${gear.kind}-${saved.length}`, name: gear.name }
      if (gear.kind === 'grinder') grinders.push(added)
      else if (gear.typeId === 'type-espresso') devices.push(added)
      return Promise.resolve()
    },
    brewCount: () => Promise.resolve(0),
    remove: () => Promise.resolve(),
  }
  return { espresso, equipment, saved }
}

const step = (id: string) =>
  screen.getByTestId(`${BREW_SETUP_STEP_TEST_ID_PREFIX}${id}`)

const checked = (id: string) => step(id).props.accessibilityState?.checked

const logBrewDisabled = () =>
  screen.getByTestId(POUR_OVER.logBrewTestId).props.accessibilityState?.disabled

async function addGear(name: string) {
  await screen.findByTestId(EQUIPMENT_FORM_TEST_ID)
  await fireEvent.changeText(screen.getByTestId(fieldTestId(LABEL_NAME)), name)
  await fireEvent.changeText(
    screen.getByTestId(fieldTestId(LABEL_BRAND)),
    'Brand',
  )
}

describe('first brew setup', () => {
  it('walks a new account from Log Shot through each missing step and back to Brews', async () => {
    const { espresso, equipment, saved } = account({ coffees: [COFFEE] })
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        espresso={espresso}
        equipment={equipment}
      />,
    )

    expect(await screen.findByTestId(BREW_SETUP_TEST_ID)).toBeTruthy()
    expect(screen.queryByText(EMPTY_SHOTS)).toBeNull()
    expect(checked('coffee')).toBe(true)
    expect(checked('grinder')).toBe(false)
    expect(screen.getByText('Add an espresso machine')).toBeTruthy()

    await fireEvent.press(screen.getByTestId(LOG_SHOT_TEST_ID))
    await addGear('Niche Zero')
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))

    await screen.findByTestId(SHOT_LIST_TEST_ID)
    await waitFor(() => expect(checked('grinder')).toBe(true))
    expect(checked('device')).toBe(false)

    await fireEvent.press(step('device'))
    await addGear('Linea Mini')
    expect(
      screen.getByTestId(selectValueTestId(LABEL_TYPE)).props.children,
    ).toBe('Espresso')
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))

    expect(await screen.findByText(EMPTY_SHOTS)).toBeTruthy()
    expect(screen.queryByTestId(BREW_SETUP_TEST_ID)).toBeNull()
    expect(saved).toEqual([
      { kind: 'grinder', name: 'Niche Zero', brand: 'Brand' },
      {
        kind: 'device',
        name: 'Linea Mini',
        brand: 'Brand',
        typeId: 'type-espresso',
      },
    ])

    await fireEvent.press(screen.getByTestId(LOG_SHOT_TEST_ID))
    expect(await screen.findByTestId(SHOT_FORM_TEST_ID)).toBeTruthy()
  }, 20_000)

  it("names the method's device and sends Log Brew to the first missing step", async () => {
    const { espresso, equipment } = account({})
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        espresso={espresso}
        equipment={equipment}
        pourOver={idleMethodBrewApi}
      />,
    )
    await screen.findByTestId(BREW_SETUP_TEST_ID)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(LABEL_BREW_METHOD)),
    )
    await fireEvent.press(screen.getByTestId(selectOptionTestId(POUR_OVER.id)))

    expect(await screen.findByText('Add a pour over dripper')).toBeTruthy()
    expect(checked('coffee')).toBe(false)

    await fireEvent.press(screen.getByTestId(POUR_OVER.logBrewTestId))
    expect(await screen.findByTestId(COFFEE_FORM_TEST_ID)).toBeTruthy()
  })

  it('keeps Log Brew disabled until the method catalog loads', async () => {
    const { espresso, equipment } = account({})
    let resolveCatalog: (catalog: MethodBrewCatalog) => void = () => {}
    const pourOver: MethodBrewApi = {
      ...idleMethodBrewApi,
      catalog: () =>
        new Promise((resolve) => {
          resolveCatalog = resolve
        }),
    }
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        espresso={espresso}
        equipment={equipment}
        pourOver={pourOver}
      />,
    )
    await screen.findByTestId(BREW_SETUP_TEST_ID)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(LABEL_BREW_METHOD)),
    )
    await fireEvent.press(screen.getByTestId(selectOptionTestId(POUR_OVER.id)))

    const logBrew = await screen.findByTestId(POUR_OVER.logBrewTestId)
    await waitFor(() =>
      expect(
        screen.getByTestId(POUR_OVER.logBrewTestId).props.accessibilityState
          ?.disabled,
      ).toBe(true),
    )
    await fireEvent.press(logBrew)
    expect(screen.queryByTestId(COFFEE_FORM_TEST_ID)).toBeNull()

    resolveCatalog({ coffees: [], methods: [], grinders: [], devices: [] })
    await waitFor(() =>
      expect(
        screen.getByTestId(POUR_OVER.logBrewTestId).props.accessibilityState
          ?.disabled,
      ).toBe(false),
    )
  })

  it('sends Log Brew to the next step once a saved grinder reaches the method catalog', async () => {
    const grinders: Array<NamedOption> = []
    const { espresso, equipment } = account({ coffees: [COFFEE], grinders })
    let reads = 0
    const pourOver: MethodBrewApi = {
      ...idleMethodBrewApi,
      catalog: () => {
        reads += 1
        const catalog = {
          coffees: [COFFEE],
          methods: [],
          grinders: [...grinders],
          devices: [],
        }
        return reads === 1
          ? Promise.resolve(catalog)
          : new Promise((resolve) => setTimeout(() => resolve(catalog), 100))
      },
    }
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        espresso={espresso}
        equipment={equipment}
        pourOver={pourOver}
      />,
    )
    await screen.findByTestId(BREW_SETUP_TEST_ID)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(LABEL_BREW_METHOD)),
    )
    await fireEvent.press(screen.getByTestId(selectOptionTestId(POUR_OVER.id)))
    await screen.findByText('Add a pour over dripper')
    await waitFor(() =>
      expect(
        screen.getByTestId(POUR_OVER.logBrewTestId).props.accessibilityState
          ?.disabled,
      ).toBe(false),
    )

    await fireEvent.press(screen.getByTestId(POUR_OVER.logBrewTestId))
    await addGear('Comandante')
    expect(screen.queryByTestId(selectTriggerTestId(LABEL_TYPE))).toBeNull()
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))

    await waitFor(() =>
      expect(
        screen.getByTestId(POUR_OVER.logBrewTestId).props.accessibilityState
          ?.disabled,
      ).toBe(false),
    )
    await fireEvent.press(screen.getByTestId(POUR_OVER.logBrewTestId))
    await screen.findByTestId(EQUIPMENT_FORM_TEST_ID)
    expect(
      screen.getByTestId(selectValueTestId(LABEL_TYPE)).props.children,
    ).toBe('Pour Over')
  })

  it('sends Log Shot to the next step once a saved grinder reaches the espresso catalog', async () => {
    const { espresso, equipment } = account({ coffees: [COFFEE] })
    let reads = 0
    const slowEspresso: EspressoApi = {
      ...espresso,
      load: () => {
        reads += 1
        return reads === 1
          ? espresso.load()
          : new Promise((resolve) =>
              setTimeout(() => resolve(espresso.load()), 100),
            )
      },
    }
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        espresso={slowEspresso}
        equipment={equipment}
      />,
    )
    await screen.findByTestId(BREW_SETUP_TEST_ID)

    await fireEvent.press(screen.getByTestId(LOG_SHOT_TEST_ID))
    await addGear('Niche Zero')
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))
    await screen.findByTestId(SHOT_LIST_TEST_ID)

    await fireEvent.press(screen.getByTestId(LOG_SHOT_TEST_ID))
    await screen.findByTestId(EQUIPMENT_FORM_TEST_ID)
    expect(
      screen.getByTestId(selectValueTestId(LABEL_TYPE)).props.children,
    ).toBe('Espresso')
  })

  it('holds Log Brew with a retry when the method catalog fails to load', async () => {
    const { espresso, equipment } = account({})
    let fail = true
    const pourOver: MethodBrewApi = {
      ...idleMethodBrewApi,
      catalog: () =>
        fail
          ? Promise.reject(new Error('offline'))
          : Promise.resolve({
              coffees: [],
              methods: [],
              grinders: [],
              devices: [],
            }),
    }
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        espresso={espresso}
        equipment={equipment}
        pourOver={pourOver}
      />,
    )
    await screen.findByTestId(BREW_SETUP_TEST_ID)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(LABEL_BREW_METHOD)),
    )
    await fireEvent.press(screen.getByTestId(selectOptionTestId(POUR_OVER.id)))

    expect(await screen.findByText(ERROR_LOAD_BREW_FORM)).toBeTruthy()
    expect(logBrewDisabled()).toBe(true)

    fail = false
    await fireEvent.press(screen.getByRole('button', { name: TRY_AGAIN }))
    expect(await screen.findByText('Add a pour over dripper')).toBeTruthy()
    await waitFor(() => expect(logBrewDisabled()).toBe(false))
    expect(screen.queryByText(ERROR_LOAD_BREW_FORM)).toBeNull()
  })

  it('holds Log Brew when the method catalog fails to refresh after a gear save', async () => {
    const grinders: Array<NamedOption> = []
    const { espresso, equipment } = account({ coffees: [COFFEE], grinders })
    let reads = 0
    const pourOver: MethodBrewApi = {
      ...idleMethodBrewApi,
      catalog: () => {
        reads += 1
        return reads === 1
          ? Promise.resolve({
              coffees: [COFFEE],
              methods: [],
              grinders: [],
              devices: [],
            })
          : Promise.reject(new Error('offline'))
      },
    }
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        espresso={espresso}
        equipment={equipment}
        pourOver={pourOver}
      />,
    )
    await screen.findByTestId(BREW_SETUP_TEST_ID)
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(LABEL_BREW_METHOD)),
    )
    await fireEvent.press(screen.getByTestId(selectOptionTestId(POUR_OVER.id)))
    await waitFor(() => expect(logBrewDisabled()).toBe(false))

    await fireEvent.press(screen.getByTestId(POUR_OVER.logBrewTestId))
    await addGear('Comandante')
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))

    expect(await screen.findByText(ERROR_LOAD_BREW_FORM)).toBeTruthy()
    expect(logBrewDisabled()).toBe(true)
    expect(screen.queryByTestId(BREW_SETUP_TEST_ID)).toBeNull()
  })

  it('holds Log Shot with a retry, and hides the stale checklist, when the espresso catalog fails to refresh after a gear save', async () => {
    const { espresso, equipment } = account({ coffees: [COFFEE] })
    let reads = 0
    let failRefresh = true
    const flakyEspresso: EspressoApi = {
      ...espresso,
      load: () => {
        reads += 1
        return reads > 1 && failRefresh
          ? Promise.reject(new Error('offline'))
          : espresso.load()
      },
    }
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        espresso={flakyEspresso}
        equipment={equipment}
      />,
    )
    await screen.findByTestId(BREW_SETUP_TEST_ID)

    await fireEvent.press(screen.getByTestId(LOG_SHOT_TEST_ID))
    await addGear('Niche Zero')
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))

    expect(await screen.findByText(ERROR_LOAD_BREW_FORM)).toBeTruthy()
    expect(screen.queryByTestId(BREW_SETUP_TEST_ID)).toBeNull()
    expect(
      screen.getByTestId(LOG_SHOT_TEST_ID).props.accessibilityState?.disabled,
    ).toBe(true)

    failRefresh = false
    await fireEvent.press(screen.getByRole('button', { name: TRY_AGAIN }))
    await screen.findByTestId(BREW_SETUP_TEST_ID)
    expect(checked('grinder')).toBe(true)
    expect(screen.queryByText(ERROR_LOAD_BREW_FORM)).toBeNull()
  })

  it('retries a failed equipment refresh from the history Try again when both fail', async () => {
    const { espresso, equipment } = account({ coffees: [COFFEE] })
    let offline = false
    let loads = 0
    let historyReads = 0
    const flakyEspresso: EspressoApi = {
      ...espresso,
      load: () => {
        loads += 1
        return loads > 1 && offline
          ? Promise.reject(new Error('offline'))
          : espresso.load()
      },
      listShots: (...args) => {
        historyReads += 1
        return historyReads > 1 && offline
          ? Promise.reject(new Error('offline'))
          : espresso.listShots(...args)
      },
    }
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        espresso={flakyEspresso}
        equipment={equipment}
      />,
    )
    await screen.findByTestId(BREW_SETUP_TEST_ID)

    await fireEvent.press(screen.getByTestId(LOG_SHOT_TEST_ID))
    await addGear('Niche Zero')
    offline = true
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))
    await screen.findByRole('button', { name: TRY_AGAIN })
    expect(screen.getAllByRole('button', { name: TRY_AGAIN })).toHaveLength(1)

    offline = false
    await fireEvent.press(screen.getByRole('button', { name: TRY_AGAIN }))
    await screen.findByTestId(BREW_SETUP_TEST_ID)
    expect(checked('grinder')).toBe(true)
    expect(screen.queryByRole('button', { name: TRY_AGAIN })).toBeNull()
  })

  it("refreshes a method catalog that isn't on screen before a gear save returns", async () => {
    const { equipment } = account({ coffees: [COFFEE] })
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    })
    let catalogReads = 0
    await client.fetchQuery({
      queryKey: [POUR_OVER.catalogKey, 'user-ada'],
      queryFn: () => {
        catalogReads += 1
        return Promise.resolve({
          coffees: [COFFEE],
          methods: [],
          grinders: [],
          devices: [],
        })
      },
    })
    const onDone = jest.fn()
    await render(
      <SafeAreaProvider initialMetrics={WINDOW_METRICS}>
        <QueryClientProvider client={client}>
          <EquipmentForm
            api={equipment}
            userId="user-ada"
            open={{ kind: 'grinder', gear: null }}
            onDone={onDone}
            onBack={() => {}}
          />
        </QueryClientProvider>
      </SafeAreaProvider>,
    )
    await addGear('Comandante')
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    expect(catalogReads).toBe(2)
  })

  it('drops a method catalog read begun before a gear save', async () => {
    const grinders: Array<NamedOption> = []
    const { equipment } = account({ coffees: [COFFEE], grinders })
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    })
    const pourOverCatalog = [POUR_OVER.catalogKey, 'user-ada']
    const catalog = () => ({
      coffees: [COFFEE],
      methods: [],
      grinders: [...grinders],
      devices: [],
    })
    let finishEarly: (value: MethodBrewCatalog) => void = () => {}
    void client.prefetchQuery({
      queryKey: pourOverCatalog,
      queryFn: () =>
        new Promise<MethodBrewCatalog>((resolve) => {
          finishEarly = resolve
        }),
    })
    const onDone = jest.fn()
    await render(
      <SafeAreaProvider initialMetrics={WINDOW_METRICS}>
        <QueryClientProvider client={client}>
          <EquipmentForm
            api={equipment}
            userId="user-ada"
            open={{ kind: 'grinder', gear: null }}
            onDone={onDone}
            onBack={() => {}}
          />
        </QueryClientProvider>
      </SafeAreaProvider>,
    )
    await addGear('Comandante')
    await fireEvent.press(screen.getByTestId(EQUIPMENT_SAVE_TEST_ID))
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    finishEarly({ ...catalog(), grinders: [] })

    const read = await client.fetchQuery({
      queryKey: pourOverCatalog,
      queryFn: () => Promise.resolve(catalog()),
      staleTime: 30_000,
    })
    expect(read.grinders.map((grinder) => grinder.name)).toEqual(['Comandante'])
  })

  it('offers Add a coffee in an empty Coffee picker', async () => {
    const { espresso, equipment } = account({})
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        espresso={espresso}
        equipment={equipment}
      />,
      { initialUrl: '/log-shot' },
    )
    await screen.findByTestId(SHOT_FORM_TEST_ID)
    await fireEvent.press(screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)))
    const add = screen.getByTestId(selectAddTestId(LABEL_COFFEE))
    expect(screen.getByText(ADD_A_COFFEE)).toBeTruthy()

    await fireEvent.press(add)
    expect(await screen.findByTestId(COFFEE_FORM_TEST_ID)).toBeTruthy()
  })
})
