import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { act } from 'react'
import { SignedInHome, renderApp } from '../test/render-app'
import { writeHostTreeArtifacts } from '../test/host-tree'
import { idleCoffeesApi } from '../coffees/types'
import { SHOT_LIST_TEST_ID, SHOT_ROW_TEST_ID_PREFIX } from '../espresso/copy'
import { COLD_BREW, LABEL_BREW_METHOD } from '../method-brew/copy'
import { selectOptionTestId, selectTriggerTestId } from '../ui/fields'
import {
  BREW_SEARCH_TEST_ID,
  CLEAR_FILTERS_TEST_ID,
  DIALED_IN_ONLY_TEST_ID,
  NO_MATCHING_BREWS,
} from './copy'
import type { EspressoApi, ShotPage, ShotRow } from '../espresso/types'
import type { MethodBrewApi, MethodBrewRow } from '../method-brew/types'
import type { BrewFilters } from './types'

const shot = (id: string, coffeeName: string, isDialedIn = false): ShotRow => ({
  id,
  coffeeId: `coffee-${id}`,
  coffeeName,
  roasterName: null,
  grinderId: 'grinder',
  brewingDeviceId: 'device',
  roastDate: null,
  grindSetting: '12',
  dose: '18',
  yield: '36',
  time: 28,
  sealed: false,
  isDialedIn,
})

const SHOTS = [
  shot('guji-1', 'Ethiopia Guji', true),
  shot('guji-2', 'Ethiopia Guji'),
  shot('huila', 'Colombia Huila'),
]

function pageOf(rows: Array<ShotRow>): ShotPage {
  return { items: rows, total: rows.length, nextCursor: null }
}

function serverMatches(row: ShotRow, filters?: BrewFilters) {
  const q = filters?.search.trim().toLowerCase() ?? ''
  return (
    (!q || row.coffeeName.toLowerCase().includes(q)) &&
    (!filters?.dialedInOnly || row.isDialedIn)
  )
}

function espressoServer(
  answer: (filters?: BrewFilters) => Promise<ShotPage> = (filters) =>
    Promise.resolve(pageOf(SHOTS.filter((row) => serverMatches(row, filters)))),
) {
  const searches: Array<string> = []
  const espresso: EspressoApi = {
    load: () =>
      Promise.resolve({ coffees: [], grinders: [], devices: [], shots: [] }),
    listShots: (_cursor, _signal, filters) => {
      searches.push(filters?.search ?? '')
      return answer(filters)
    },
    loadPrefill: () => Promise.resolve(null),
    create: () => Promise.resolve(),
  }
  return { espresso, searches }
}

const row = (id: string) =>
  screen.queryByTestId(`${SHOT_ROW_TEST_ID_PREFIX}${id}`)

async function renderBrews(apis: {
  espresso: EspressoApi
  coldBrew?: MethodBrewApi
}) {
  return await renderApp(
    <SignedInHome
      name="Ada Lovelace"
      userId="user-ada"
      coffees={idleCoffeesApi}
      {...apis}
    />,
  )
}

describe('Brews search', () => {
  it('searches Shots on the server, and clearing the box shows every Shot again', async () => {
    const { espresso, searches } = espressoServer()
    const view = await renderBrews({ espresso })
    expect(
      await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}huila`),
    ).toBeTruthy()

    await fireEvent.changeText(screen.getByTestId(BREW_SEARCH_TEST_ID), 'GUJI ')

    await waitFor(() => expect(row('huila')).toBeNull())
    expect(row('guji-1')).toBeTruthy()
    expect(row('guji-2')).toBeTruthy()
    expect(searches).toContain('GUJI ')
    writeHostTreeArtifacts(view)

    await fireEvent.press(screen.getByTestId(DIALED_IN_ONLY_TEST_ID))
    await waitFor(() => expect(row('guji-2')).toBeNull())
    expect(row('guji-1')).toBeTruthy()

    await fireEvent.changeText(screen.getByTestId(BREW_SEARCH_TEST_ID), 'kenya')
    expect(await screen.findByText(NO_MATCHING_BREWS)).toBeTruthy()

    await fireEvent.press(screen.getByTestId(CLEAR_FILTERS_TEST_ID))
    expect(
      await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}huila`),
    ).toBeTruthy()
    expect(screen.getByTestId(BREW_SEARCH_TEST_ID).props.value).toBe('')
    expect(
      screen.getByTestId(DIALED_IN_ONLY_TEST_ID).props.accessibilityState
        ?.selected,
    ).toBe(false)
  })

  it('lets a tap reach Clear filters while the search keyboard is up', async () => {
    const { espresso } = espressoServer()
    await renderBrews({ espresso })
    await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}huila`)
    expect(
      screen.getByTestId(SHOT_LIST_TEST_ID).props.keyboardShouldPersistTaps,
    ).toBe('handled')

    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(LABEL_BREW_METHOD)),
    )
    await fireEvent.press(
      await screen.findByTestId(selectOptionTestId('coldbrew')),
    )
    expect(
      (await screen.findByTestId(COLD_BREW.listTestId)).props
        .keyboardShouldPersistTaps,
    ).toBe('handled')
  })

  it('waits for typing to pause before it searches', async () => {
    const { espresso, searches } = espressoServer()
    await renderBrews({ espresso })
    await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}huila`)

    const box = screen.getByTestId(BREW_SEARCH_TEST_ID)
    await fireEvent.changeText(box, 'h')
    await fireEvent.changeText(box, 'hu')
    await fireEvent.changeText(box, 'hui')

    await waitFor(() => expect(row('guji-1')).toBeNull())
    expect(searches).toEqual(['', 'hui'])
  })

  it('never shows an older search’s page after a newer one', async () => {
    const late: Array<() => void> = []
    const { espresso } = espressoServer((filters) => {
      const page = pageOf(SHOTS.filter((r) => serverMatches(r, filters)))
      if (filters?.search === 'ethiopia') {
        return new Promise((resolve) => late.push(() => resolve(page)))
      }
      return Promise.resolve(page)
    })
    await renderBrews({ espresso })
    await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}huila`)

    const box = screen.getByTestId(BREW_SEARCH_TEST_ID)
    await fireEvent.changeText(box, 'ethiopia')
    await waitFor(() => expect(late).toHaveLength(1))
    await fireEvent.changeText(box, 'colombia')
    expect(
      await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}huila`),
    ).toBeTruthy()
    expect(row('guji-1')).toBeNull()

    await act(async () => {
      for (const resolve of late) resolve()
    })

    expect(row('guji-1')).toBeNull()
    expect(row('huila')).toBeTruthy()
  })

  it('searches the other Brews lists, and resets the search on a method switch', async () => {
    const cold = (id: string, coffeeName: string): MethodBrewRow => ({
      id,
      coffeeName,
      roasterName: null,
      methodName: '',
      brewingDeviceId: 'toddy',
      grindSetting: '28',
      dose: '100',
      water: '1000',
      time: 1080,
      sealed: false,
      isDialedIn: false,
    })
    const brews = [
      cold('cold-guji', 'Ethiopia Guji'),
      cold('cold-huila', 'Huila'),
    ]
    const searches: Array<string> = []
    const coldBrew: MethodBrewApi = {
      list: (_offset, _signal, filters) => {
        searches.push(filters?.search ?? '')
        const q = filters?.search.trim().toLowerCase() ?? ''
        const items = brews.filter((b) =>
          b.coffeeName.toLowerCase().includes(q),
        )
        return Promise.resolve({ items, total: items.length })
      },
      catalog: () =>
        Promise.resolve({
          coffees: [],
          methods: [],
          grinders: [],
          devices: [],
        }),
      latest: () => Promise.resolve(null),
      addMethod: () => Promise.reject(new Error('unused')),
      create: () => Promise.resolve(),
    }
    const { espresso } = espressoServer()
    await renderBrews({ espresso, coldBrew })
    await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}huila`)
    await fireEvent.changeText(screen.getByTestId(BREW_SEARCH_TEST_ID), 'guji')
    await waitFor(() => expect(row('huila')).toBeNull())

    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(LABEL_BREW_METHOD)),
    )
    await fireEvent.press(
      await screen.findByTestId(selectOptionTestId('coldbrew')),
    )
    expect(
      await screen.findByTestId(`${COLD_BREW.rowTestIdPrefix}cold-huila`),
    ).toBeTruthy()
    expect(screen.getByTestId(BREW_SEARCH_TEST_ID).props.value).toBe('')

    await fireEvent.changeText(screen.getByTestId(BREW_SEARCH_TEST_ID), 'huila')
    await waitFor(() =>
      expect(
        screen.queryByTestId(`${COLD_BREW.rowTestIdPrefix}cold-guji`),
      ).toBeNull(),
    )
    expect(searches).toEqual(['', 'huila'])
  })
})
