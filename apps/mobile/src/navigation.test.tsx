import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'
import { BackHandler } from 'react-native'
import { App } from './App'
import {
  SIGN_IN_GOOGLE_TEST_ID,
  SIGN_IN_SCREEN_TEST_ID,
} from './auth/SignInScreen'
import {
  COFFEE_DETAIL_BACK_TEST_ID,
  COFFEE_DETAIL_TEST_ID,
  COFFEE_FORM_SAVE_TEST_ID,
  COFFEE_LIST_TEST_ID,
  COFFEE_ROW_TEST_ID_PREFIX,
  ERROR_LOAD_COFFEES,
  LABEL_ROAST_LEVEL,
} from './coffees/copy'
import { idleCoffeesApi } from './coffees/types'
import {
  BACK,
  EQUIPMENT_FORM_TEST_ID,
  EQUIPMENT_LIST_TEST_ID,
  EQUIPMENT_SAVE_TEST_ID,
  ERROR_LOAD_EQUIPMENT,
} from './equipment/copy'
import { idleEquipmentApi } from './equipment/types'
import {
  SHOT_FORM_TEST_ID,
  SHOT_LIST_TEST_ID,
  TRY_AGAIN,
} from './espresso/copy'
import { idleEspressoApi } from './espresso/types'
import {
  SignedInHome,
  backSwipeEnabled,
  openTab,
  renderApp,
  signedInAuth,
} from './test/render-app'
import { selectSheetTestId, selectTriggerTestId } from './ui/fields'
import { WELCOME_SCREEN_TEST_ID } from './welcome'
import type { CoffeeRow, CoffeesApi } from './coffees/types'
import type { EquipmentApi } from './equipment/types'

const GUJI: CoffeeRow = {
  id: 'coffee-guji',
  name: 'Ethiopia Guji',
  notes: null,
  roasterId: null,
  roaster: { name: 'Sey' },
  roastLevelId: null,
  roastLevel: null,
  origins: [],
  varieties: [],
  isDialedIn: false,
}

const coffees: CoffeesApi = {
  ...idleCoffeesApi,
  list: () => Promise.resolve([GUJI]),
}

const equipment: EquipmentApi = {
  ...idleEquipmentApi,
  list: () =>
    Promise.resolve({
      grinders: [{ id: 'grinder-ode', name: 'Ode', brand: 'Fellow' }],
      devices: [],
    }),
}

const offlineEquipment: EquipmentApi = {
  ...equipment,
  list: () => Promise.reject(new Error('offline')),
}

function appStackRoutes(
  state: ReturnType<Awaited<ReturnType<typeof renderApp>>['getRouterState']>,
) {
  const root = state?.routes[0]?.state
  const app = root?.routes.find((route) => route.name === '(app)')?.state
  return app?.routes.map((route) => route.name)
}

function home() {
  return (
    <SignedInHome
      userId="user-ada"
      name="Ada Lovelace"
      coffees={coffees}
      equipment={equipment}
    />
  )
}

describe('navigation', () => {
  it('opens a Coffee from its link, with Back to the tabs', async () => {
    await renderApp(home(), { initialUrl: '/coffees/coffee-guji' })

    expect(await screen.findByTestId(COFFEE_DETAIL_TEST_ID)).toBeTruthy()
    expect(screen.getByLabelText('Ethiopia Guji')).toBeTruthy()
    expect(screen).toHavePathname('/coffees/coffee-guji')

    await fireEvent.press(screen.getByTestId(COFFEE_DETAIL_BACK_TEST_ID))
    expect(await screen.findByTestId(WELCOME_SCREEN_TEST_ID)).toBeTruthy()
    expect(screen.queryByTestId(COFFEE_DETAIL_TEST_ID)).toBeNull()
  })

  it('pushes a Coffee over the Coffees tab and pops back to it', async () => {
    await renderApp(home())
    await openTab('/coffees')
    await fireEvent.press(
      await screen.findByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}coffee-guji`),
    )

    expect(screen).toHavePathname('/coffees/coffee-guji')
    expect(screen.queryByTestId(COFFEE_LIST_TEST_ID)).toBeNull()

    await fireEvent.press(screen.getByTestId(COFFEE_DETAIL_BACK_TEST_ID))
    expect(await screen.findByTestId(COFFEE_LIST_TEST_ID)).toBeTruthy()
    expect(screen).toHavePathname('/coffees')
  })

  it('sends a link to a Coffee outside the user library to their Coffees', async () => {
    await renderApp(home(), { initialUrl: '/coffees/coffee-someone-else' })

    expect(await screen.findByTestId(COFFEE_LIST_TEST_ID)).toBeTruthy()
    expect(screen).toHavePathname('/coffees')
    expect(screen.queryByTestId(COFFEE_DETAIL_TEST_ID)).toBeNull()
  })

  it('opens a Grinder from its link, and sends an unknown kind to Equipment', async () => {
    const view = await renderApp(home(), {
      initialUrl: '/equipment/grinder/grinder-ode',
    })
    expect(await screen.findByTestId(EQUIPMENT_FORM_TEST_ID)).toBeTruthy()
    expect(screen.getByDisplayValue('Ode')).toBeTruthy()
    await view.unmount()

    await renderApp(home(), { initialUrl: '/equipment/spoon/new' })
    expect(await screen.findByTestId(EQUIPMENT_LIST_TEST_ID)).toBeTruthy()
    expect(screen).toHavePathname('/equipment')
  })

  it('opens Log Shot from its link once the catalog loads', async () => {
    await renderApp(home(), { initialUrl: '/log-shot' })

    expect(await screen.findByTestId(SHOT_FORM_TEST_ID)).toBeTruthy()
    expect(screen).toHavePathname('/log-shot')
  })

  it('sends a Log Shot link to Brews when equipment fails to load', async () => {
    const view = await renderApp(
      <SignedInHome
        userId="user-ada"
        name="Ada Lovelace"
        espresso={{
          ...idleEspressoApi,
          load: () => Promise.reject(new Error('offline')),
          listShots: () => new Promise(() => {}),
        }}
      />,
      { initialUrl: '/log-shot' },
    )

    expect(await screen.findByRole('button', { name: TRY_AGAIN })).toBeTruthy()
    expect(screen).toHavePathname('/')
    expect(appStackRoutes(view.getRouterState())).toEqual(['(tabs)'])
  })

  it('offers Try again on a Coffee link whose list failed to load', async () => {
    let fail = true
    await renderApp(
      <SignedInHome
        userId="user-ada"
        name="Ada Lovelace"
        coffees={{
          ...coffees,
          list: () =>
            fail
              ? Promise.reject(new Error('offline'))
              : Promise.resolve([GUJI]),
        }}
      />,
      { initialUrl: '/coffees/coffee-guji' },
    )

    expect(await screen.findByText(ERROR_LOAD_COFFEES)).toBeTruthy()
    expect(screen).toHavePathname('/coffees/coffee-guji')
    fail = false
    await fireEvent.press(screen.getByRole('button', { name: TRY_AGAIN }))
    expect(await screen.findByTestId(COFFEE_DETAIL_TEST_ID)).toBeTruthy()
  })

  it('offers Try again on a gear link whose list failed to load', async () => {
    let fail = true
    await renderApp(
      <SignedInHome
        userId="user-ada"
        name="Ada Lovelace"
        equipment={{
          ...equipment,
          list: () =>
            fail ? Promise.reject(new Error('offline')) : equipment.list(),
        }}
      />,
      { initialUrl: '/equipment/grinder/grinder-ode' },
    )

    expect(await screen.findByText(ERROR_LOAD_EQUIPMENT)).toBeTruthy()
    expect(screen).toHavePathname('/equipment/grinder/grinder-ode')
    fail = false
    await fireEvent.press(screen.getByRole('button', { name: TRY_AGAIN }))
    expect(await screen.findByTestId(EQUIPMENT_FORM_TEST_ID)).toBeTruthy()
  })

  it.each([
    ['Coffee', '/coffees/coffee-guji'],
    ['gear', '/equipment/grinder/grinder-ode'],
  ])(
    'keeps Back working on a %s link whose load failed, even while retrying',
    async (_, link) => {
      const failThenHang = () => {
        let calls = 0
        return () => {
          calls += 1
          return calls === 1
            ? Promise.reject(new Error('offline'))
            : new Promise<never>(() => {})
        }
      }
      await renderApp(
        <SignedInHome
          userId="user-ada"
          name="Ada Lovelace"
          coffees={{ ...coffees, list: failThenHang() }}
          equipment={{ ...equipment, list: failThenHang() }}
        />,
        { initialUrl: link },
      )

      await fireEvent.press(
        await screen.findByRole('button', { name: TRY_AGAIN }),
      )
      await fireEvent.press(screen.getByRole('button', { name: BACK }))
      expect(screen).not.toHavePathname(link)
    },
  )

  it.each([
    [
      'a missing Coffee',
      '/coffees/coffee-nope',
      '/coffees',
      equipment,
      ['(tabs)'],
    ],
    [
      'a missing Coffee edit',
      '/coffees/coffee-nope/edit',
      '/coffees',
      equipment,
      ['(tabs)'],
    ],
    [
      'a missing Grinder',
      '/equipment/grinder/grinder-nope',
      '/equipment',
      equipment,
      ['(tabs)', 'equipment/index'],
    ],
    [
      'an unknown new gear kind',
      '/equipment/spoon/new',
      '/equipment',
      equipment,
      ['(tabs)', 'equipment/index'],
    ],
    ['an unknown brew method', '/log-brew/turkish', '/', equipment, ['(tabs)']],
    [
      'an unknown gear kind whose list failed',
      '/equipment/spoon/x',
      '/equipment',
      offlineEquipment,
      ['(tabs)', 'equipment/index'],
    ],
  ])(
    'falls back from %s to the screen it belongs to',
    async (_, link, fallback, gear, stack) => {
      const view = await renderApp(
        <SignedInHome
          userId="user-ada"
          name="Ada Lovelace"
          coffees={coffees}
          equipment={gear}
        />,
        { initialUrl: link },
      )

      await waitFor(() => expect(screen).toHavePathname(fallback))
      expect(appStackRoutes(view.getRouterState())).toEqual(stack)
    },
  )

  it('sends an unknown brew method to Brews', async () => {
    await renderApp(home(), { initialUrl: '/log-brew/turkish' })

    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(screen).toHavePathname('/')
  })

  it('keeps the user on the Coffee form while its save is out', async () => {
    const coffee: CoffeeRow = {
      ...GUJI,
      roasterId: 'roaster-sey',
      roastLevelId: 'level-light',
      roastLevel: { name: 'Light' },
    }
    await renderApp(
      <SignedInHome
        userId="user-ada"
        name="Ada Lovelace"
        coffees={{
          ...coffees,
          list: () => Promise.resolve([coffee]),
          save: () => new Promise<void>(() => {}),
        }}
      />,
      { initialUrl: '/coffees/coffee-guji/edit' },
    )
    const save = await screen.findByTestId(COFFEE_FORM_SAVE_TEST_ID)
    expect(backSwipeEnabled(screen)).not.toBe(false)

    await fireEvent.press(save)
    expect(backSwipeEnabled(screen)).toBe(false)
  })

  it('keeps the user on the Equipment form while its save is out', async () => {
    await renderApp(
      <SignedInHome
        userId="user-ada"
        name="Ada Lovelace"
        equipment={{ ...equipment, save: () => new Promise<void>(() => {}) }}
      />,
      { initialUrl: '/equipment/grinder/grinder-ode' },
    )
    const save = await screen.findByTestId(EQUIPMENT_SAVE_TEST_ID)
    expect(backSwipeEnabled(screen)).not.toBe(false)

    await fireEvent.press(save)
    expect(backSwipeEnabled(screen)).toBe(false)
  })

  it('closes an open picker on Android Back and stays on the form', async () => {
    const live: Array<() => boolean | null | undefined> = []
    const addListener = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_, handler) => {
        const listener = () =>
          handler({ type: 'hardwareBackPress', timeStamp: 0 })
        live.push(listener)
        return { remove: () => void live.splice(live.indexOf(listener), 1) }
      })
    try {
      await renderApp(home(), { initialUrl: '/coffees/coffee-guji/edit' })
      await fireEvent.press(
        await screen.findByTestId(selectTriggerTestId(LABEL_ROAST_LEVEL)),
      )
      expect(
        screen.getByTestId(selectSheetTestId(LABEL_ROAST_LEVEL)),
      ).toBeTruthy()

      await act(() => {
        for (const listener of [...live].reverse()) if (listener()) return
      })

      expect(
        screen.queryByTestId(selectSheetTestId(LABEL_ROAST_LEVEL)),
      ).toBeNull()
      expect(screen).toHavePathname('/coffees/coffee-guji/edit')
      expect(screen.getByTestId(COFFEE_FORM_SAVE_TEST_ID)).toBeTruthy()
    } finally {
      addListener.mockRestore()
    }
  })

  it('leaves Android Back to the form on top when a form under it settles', async () => {
    const live: Array<() => boolean | null | undefined> = []
    const addListener = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_, handler) => {
        const listener = () =>
          handler({ type: 'hardwareBackPress', timeStamp: 0 })
        live.push(listener)
        return { remove: () => void live.splice(live.indexOf(listener), 1) }
      })
    try {
      let fail: () => void = () => {}
      const coffee: CoffeeRow = {
        ...GUJI,
        roasterId: 'roaster-sey',
        roastLevelId: 'level-light',
        roastLevel: { name: 'Light' },
      }
      await renderApp(
        <SignedInHome
          userId="user-ada"
          name="Ada Lovelace"
          coffees={{
            ...coffees,
            list: () => Promise.resolve([coffee]),
            save: () =>
              new Promise<void>((_, reject) => {
                fail = () => reject(new Error('offline'))
              }),
          }}
          equipment={{ ...equipment, save: () => new Promise<void>(() => {}) }}
        />,
        { initialUrl: '/coffees/coffee-guji/edit' },
      )
      await fireEvent.press(await screen.findByTestId(COFFEE_FORM_SAVE_TEST_ID))
      await act(() => router.push('/equipment/grinder/grinder-ode'))
      await fireEvent.press(await screen.findByTestId(EQUIPMENT_SAVE_TEST_ID))
      await act(async () => {
        fail()
      })

      await act(() => {
        for (const listener of [...live].reverse()) if (listener()) return
      })
      expect(screen).toHavePathname('/equipment/grinder/grinder-ode')
    } finally {
      addListener.mockRestore()
    }
  })

  it('shows sign-in for a link opened while signed out', async () => {
    const auth = { ...signedInAuth({ userId: 'u', name: 'u' }), session: null }
    await renderApp(<App auth={auth} coffees={coffees} />, {
      initialUrl: '/coffees/coffee-guji',
    })

    expect(screen.getByTestId(SIGN_IN_SCREEN_TEST_ID)).toBeTruthy()
    expect(screen.queryByTestId(COFFEE_DETAIL_TEST_ID)).toBeNull()
  })

  it('waits for the first session read before showing sign-in', async () => {
    const auth = {
      ...signedInAuth({ userId: 'u', name: 'u' }),
      session: null,
      loading: true,
    }
    const view = await renderApp(<App auth={auth} />)
    expect(screen.queryByTestId(SIGN_IN_SCREEN_TEST_ID)).toBeNull()

    await view.rerender(<App auth={{ ...auth, loading: false }} />)
    expect(screen.getByTestId(SIGN_IN_GOOGLE_TEST_ID)).toBeEnabled()
  })

  it('keeps sign-in on screen while the session refetches after sign-out', async () => {
    const signedIn = signedInAuth({ userId: 'u', name: 'u' })
    const view = await renderApp(<App auth={signedIn} />)
    expect(screen.getByTestId(WELCOME_SCREEN_TEST_ID)).toBeTruthy()

    await view.rerender(<App auth={{ ...signedIn, session: null }} />)
    expect(screen.getByTestId(SIGN_IN_GOOGLE_TEST_ID)).toBeEnabled()

    await view.rerender(
      <App auth={{ ...signedIn, session: null, loading: true }} />,
    )
    expect(screen.getByTestId(SIGN_IN_SCREEN_TEST_ID)).toBeTruthy()
    expect(screen.getByTestId(SIGN_IN_GOOGLE_TEST_ID)).toBeDisabled()
  })
})
