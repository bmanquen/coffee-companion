import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { SignedInHome } from '../auth/SignedInHome'
import { idleEspressoApi } from '../espresso/types'
import { writeHostTreeArtifacts } from '../test/host-tree'
import {
  fieldTestId,
  selectAddTestId,
  selectOptionTestId,
  selectSearchTestId,
  selectTriggerTestId,
  selectValueTestId,
} from '../ui/fields'
import {
  ADD_COFFEE_TEST_ID,
  COFFEE_FORM_ERROR_TEST_ID,
  COFFEE_FORM_SAVE_TEST_ID,
  COFFEE_FORM_TEST_ID,
  COFFEE_LIST_TEST_ID,
  COFFEE_ROW_TEST_ID_PREFIX,
  EDIT_COFFEE_TEST_ID,
  ENTER_A_NAME,
  LABEL_NAME,
  LABEL_NOTES,
  LABEL_ROASTER,
  LABEL_ROAST_LEVEL,
  SELECT_A_ROASTER,
  SELECT_A_ROAST_LEVEL,
  TAB_COFFEES_TEST_ID,
  originLabel,
} from './copy'
import type { CoffeeLookups, CoffeeRow, CoffeesApi } from './types'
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
  const view = await render(
    <SignedInHome
      name="Ada Lovelace"
      userId="user-ada"
      onSignOut={() => {}}
      coffees={api}
      espresso={espresso}
    />,
  )
  await fireEvent.press(screen.getByTestId(TAB_COFFEES_TEST_ID))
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
    await screen.findByTestId(COFFEE_FORM_TEST_ID)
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

  it('edits a Coffee starting from its current values', async () => {
    const api = fakeApi()
    await renderHome(api)
    await fireEvent.press(
      screen.getByTestId(`${COFFEE_ROW_TEST_ID_PREFIX}${GUJI.id}`),
    )
    await fireEvent.press(await screen.findByTestId(EDIT_COFFEE_TEST_ID))

    const name = await screen.findByTestId(fieldTestId(LABEL_NAME))
    expect(name.props.value).toBe('Ethiopia Guji')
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
