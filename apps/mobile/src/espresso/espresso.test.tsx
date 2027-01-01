import { router } from 'expo-router'
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { SHOT_IDEMPOTENCY_DELETED } from '@coffee-companion/api/lib/espresso'
import {
  AccessibilityInfo,
  BackHandler,
  Keyboard,
  Platform,
  StyleSheet,
  TextInput,
} from 'react-native'
import { calendarDateFromLocalDate } from '@coffee-companion/api/lib/calendar-date'
import {
  NAME_MAX_LENGTH,
  NOTES_MAX_LENGTH,
  ROAST_DATE_AFTER_BREW,
} from '@coffee-companion/api/lib/text-limits'
import { TRPC_CONFLICT } from '../api-error'
import { App } from '../App'
import { QueryProvider } from '../query'
import { SignedInHome, backSwipeEnabled, renderApp } from '../test/render-app'
import { writeHostTreeArtifacts } from '../test/host-tree'
import { clearDate, pickDate, shownDate } from '../test/pick-date'
import {
  datePickerTestId,
  dateTriggerTestId,
  formatCalendarDate,
} from '../ui/date-field'
import { renderWithPicker } from '../test/render-picker'
import { SIGN_OUT_TEST_ID } from '../welcome'
import {
  fieldTestId,
  selectKeyboardTestId,
  selectOptionTestId,
  selectSearchTestId,
  selectSheetTestId,
  selectTriggerA11yLabel,
  selectTriggerTestId,
  selectValueTestId,
} from '../ui/fields'
import { markLabel } from '../dialed-in/copy'
import { idleDialedInApi } from '../dialed-in/types'
import { ShotForm, consumeHardwareBack } from './ShotForm'
import {
  BACK,
  EMPTY_SHOTS,
  ERROR_LOAD_FAILED,
  ERROR_LOAD_MORE_FAILED,
  ERROR_PREFILL_FAILED,
  ERROR_SAVE_FAILED,
  LABEL_COFFEE,
  LABEL_DEVICE,
  LABEL_DOSE,
  LABEL_GRIND,
  LABEL_GRINDER,
  LABEL_NOTES,
  LABEL_ROAST_DATE,
  LABEL_TIME,
  LABEL_YIELD,
  LOADING_MORE_SHOTS,
  LOADING_SHOTS,
  LOAD_MORE_SHOTS,
  LOG,
  LOGGING,
  LOG_ESPRESSO_HEADING,
  LOG_SHOT,
  LOG_SHOT_TEST_ID,
  LOG_TEST_ID,
  MUST_BE_A_NUMBER,
  SEALED_SHOT,
  SELECT_COFFEE_ERROR,
  SELECT_DEVICE,
  SELECT_DEVICE_ERROR,
  SELECT_GRINDER,
  SELECT_GRINDER_ERROR,
  SELECT_ROAST_DATE,
  SHOT_FORM_KEYBOARD_TEST_ID,
  SHOT_FORM_PREFILL_ERROR_TEST_ID,
  SHOT_FORM_TEST_ID,
  SHOT_LIST_TEST_ID,
  SHOT_ROW_TEST_ID_PREFIX,
  TRYING_AGAIN,
  TRY_AGAIN,
} from './copy'
import type { EspressoShotCursor } from '@coffee-companion/api/lib/espresso'
import type { EspressoApi, EspressoCatalog, ShotCreate, ShotRow } from './types'
import type { Auth } from '../auth/use-auth'

const COFFEE = '00000000-0000-4000-8000-000000000001'
const COFFEE_B = '00000000-0000-4000-8000-000000000002'
const GRINDER = '00000000-0000-4000-8000-000000000003'
const GRINDER_B = '00000000-0000-4000-8000-000000000006'
const ESP_DEVICE = '00000000-0000-4000-8000-000000000005'
const ADA_ID = 'user-ada'
const ALAN_ID = 'user-alan'
const GRIND_MARKER = 'verify-grind-7'
const LOGGED_RECIPE = `Grind ${GRIND_MARKER} · Dose 18g · Yield 36g · Ratio 1:2 · Time 30s`
const TRPC_FORBIDDEN = 'FORBIDDEN'
const TRPC_INTERNAL = 'INTERNAL_SERVER_ERROR'
const IDEMPOTENCY_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const signedIn: Auth = {
  session: {
    user: {
      id: ADA_ID,
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    },
  },
  loading: false,
  busy: false,
  error: null,
  mode: 'sign-in',
  showApple: true,
  setMode: () => {},
  signInGoogle: async () => {},
  signInApple: async () => {},
  signInE2E: async () => {},
  signInEmail: async () => {},
  signUpEmail: async () => {},
  emailSentTo: null,
  clearEmailSent: () => {},
  clearError: () => {},
  signOut: async () => {},
  refreshSession: async () => {},
}

function seedShot(overrides: Partial<ShotRow> = {}): ShotRow {
  return {
    id: 'shot-1',
    coffeeId: COFFEE,
    coffeeName: 'Ethiopia Guji',
    roasterName: null,
    grinderId: GRINDER,
    brewingDeviceId: ESP_DEVICE,
    roastDate: '2026-05-01',
    grindSetting: '21',
    dose: '18',
    yield: '36',
    time: 27,
    sealed: false,
    isDialedIn: false,
    ...overrides,
  }
}

const PAGE_CURSOR_PREFIX = 'after:'

function pageCursor(shotId: string): EspressoShotCursor {
  return `${PAGE_CURSOR_PREFIX}${shotId}`
}

function pageFrom(all: Array<ShotRow>, cursor?: EspressoShotCursor | null) {
  if (!cursor) {
    const items = all.slice(0, 20)
    return {
      items,
      total: all.length,
      nextCursor:
        items.length > 0 && items.length < all.length
          ? pageCursor(items[items.length - 1].id)
          : null,
    }
  }
  const index = all.findIndex((shot) => pageCursor(shot.id) === cursor)
  if (index < 0) {
    return { items: [], total: all.length, nextCursor: null }
  }
  const items = all.slice(index + 1, index + 1 + 20)
  return {
    items,
    total: all.length,
    nextCursor:
      items.length > 0 && index + 1 + items.length < all.length
        ? pageCursor(items[items.length - 1].id)
        : null,
  }
}

function catalog(overrides: Partial<EspressoCatalog> = {}): EspressoCatalog {
  const shots = overrides.shots ?? [seedShot()]
  return {
    coffees: [{ id: COFFEE, name: 'Ethiopia Guji' }],
    grinders: [{ id: GRINDER, name: 'Niche Zero' }],
    devices: [{ id: ESP_DEVICE, name: 'Linea Mini' }],
    ...overrides,
    shots,
  }
}

function pagingFor(
  getShots: () => Array<ShotRow>,
): Pick<EspressoApi, 'listShots' | 'loadPrefill'> {
  return {
    listShots: (cursor) => Promise.resolve(pageFrom(getShots(), cursor)),
    loadPrefill: (coffeeId) => {
      const shots = getShots()
      return Promise.resolve(
        shots.find((shot) => shot.coffeeId === coffeeId && !shot.sealed) ??
          null,
      )
    },
  }
}

function fakeApi(
  initial: EspressoCatalog,
  hooks: {
    create?: (input: ShotCreate) => void
    load?: (catalog: EspressoCatalog) => EspressoCatalog
  } = {},
): { api: EspressoApi; created: Array<ShotCreate> } {
  const created: Array<ShotCreate> = []
  let shots = [...initial.shots]
  const api: EspressoApi = {
    load: () =>
      Promise.resolve().then(() => {
        const page = pageFrom(shots)
        const next = {
          ...initial,
          shots: page.items,
          total: page.total,
          nextCursor: page.nextCursor,
        }
        return hooks.load ? hooks.load(next) : next
      }),
    listShots: (cursor) => Promise.resolve(pageFrom(shots, cursor)),
    loadPrefill: (coffeeId) =>
      Promise.resolve(
        shots.find((shot) => shot.coffeeId === coffeeId && !shot.sealed) ??
          null,
      ),
    create: (input) =>
      Promise.resolve().then(() => {
        if (hooks.create) {
          hooks.create(input)
          return
        }
        created.push(input)
        shots = [
          {
            id: `shot-${created.length + 1}`,
            coffeeId: input.coffeeId,
            coffeeName:
              initial.coffees.find((coffee) => coffee.id === input.coffeeId)
                ?.name ?? 'Unknown coffee',
            roasterName: null,
            grinderId: input.grinderId,
            brewingDeviceId: input.brewingDeviceId,
            roastDate: input.roastDate,
            grindSetting: input.grindSetting,
            dose: input.dose,
            yield: input.yield,
            time: input.time,
            sealed: false,
            isDialedIn: false,
          },
          ...shots,
        ]
      }),
  }
  return { api, created }
}

// Lays out the keyboard-avoiding view and raises a 300pt keyboard over its
// bottom, so padding behavior that is enabled pads by the overlap.
async function raiseKeyboardOver(
  testId: string,
  keyboardListeners: jest.SpyInstance,
) {
  await fireEvent(screen.getByTestId(testId), 'layout', {
    persist: () => {},
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } },
  })
  const shown =
    Platform.OS === 'android' ? 'keyboardDidShow' : 'keyboardWillShow'
  await act(async () => {
    for (const [event, handler] of keyboardListeners.mock.calls) {
      if (event !== shown) continue
      handler({
        duration: 0,
        endCoordinates: { screenX: 0, screenY: 500, width: 390, height: 300 },
      })
    }
    await Promise.resolve()
  })
  return StyleSheet.flatten(screen.getByTestId(testId).props.style)
    .paddingBottom
}

async function press(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }))
}

async function openForm() {
  await press(LOG_SHOT)
  expect(screen.getByTestId(SHOT_FORM_TEST_ID)).toBeTruthy()
}

async function pickSelect(label: string, optionId: string) {
  await fireEvent.press(screen.getByTestId(selectTriggerTestId(label)))
  expect(screen.getByTestId(selectSheetTestId(label))).toBeTruthy()
  await fireEvent.press(screen.getByTestId(selectOptionTestId(optionId)))
  expect(screen.queryByTestId(selectSheetTestId(label))).toBeNull()
}

// Jest lays nothing out, so the shot list renders only its first page of
// rows; a screen tall enough for every row lets it render the rest.
async function showAllRows() {
  const list = screen.getByTestId(SHOT_LIST_TEST_ID)
  const size = { width: 400, height: 100_000 }
  await fireEvent(list, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, ...size } },
  })
  await fireEvent(list, 'contentSizeChange', size.width, size.height)
  await fireEvent.scroll(list, {
    nativeEvent: {
      contentOffset: { x: 0, y: 0 },
      contentSize: size,
      layoutMeasurement: size,
    },
  })
}

async function pickCoffee() {
  await pickSelect(LABEL_COFFEE, COFFEE)
  await waitFor(() =>
    expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate('2026-05-01')),
  )
}

async function enterRecipe(grind = GRIND_MARKER) {
  await fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), '18')
  await fireEvent.changeText(screen.getByLabelText(LABEL_YIELD), '36')
  await fireEvent.changeText(screen.getByLabelText(LABEL_TIME), '30')
  await fireEvent.changeText(screen.getByLabelText(LABEL_GRIND), grind)
  expect(screen.getByDisplayValue(grind)).toBeTruthy()
}

describe('log espresso shot', () => {
  it('picks a coffee, saves a shot, and shows it in the list', async () => {
    const { api, created } = fakeApi(catalog())
    const view = await renderApp(<App auth={signedIn} espresso={api} />)

    expect(screen.getByText('Ethiopia Guji')).toBeTruthy()
    expect(screen.getByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()

    await openForm()
    expect(
      screen.getByRole('header', { name: LOG_ESPRESSO_HEADING }),
    ).toBeTruthy()

    await pickCoffee()
    await enterRecipe()
    await press(LOG)

    expect(created).toHaveLength(1)
    expect(screen.getByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(created[0]).toEqual({
      coffeeId: COFFEE,
      grinderId: GRINDER,
      brewingDeviceId: ESP_DEVICE,
      roastDate: '2026-05-01',
      dose: '18',
      yield: '36',
      time: 30,
      grindSetting: GRIND_MARKER,
      notes: null,
      idempotencyKey: expect.stringMatching(IDEMPOTENCY_KEY_PATTERN),
    })

    expect(screen.getByText(LOGGED_RECIPE)).toBeTruthy()

    writeHostTreeArtifacts(view)
  }, 15_000)

  it('moves from Dose to Yield and Time with the return key and closes the keyboard on drag', async () => {
    const focus = jest.spyOn(TextInput.prototype, 'focus')
    try {
      const { api } = fakeApi(catalog())
      await renderApp(<App auth={signedIn} espresso={api} />)
      await openForm()
      const field = (label: string) => screen.getByTestId(fieldTestId(label))

      expect(field(LABEL_DOSE).props.keyboardType).toBe(
        'numbers-and-punctuation',
      )
      expect(field(LABEL_DOSE).props.returnKeyType).toBe('next')
      await fireEvent(field(LABEL_DOSE), 'submitEditing')
      await fireEvent(field(LABEL_YIELD), 'submitEditing')
      expect(focus.mock.contexts.map((input) => input.props.testID)).toEqual([
        fieldTestId(LABEL_YIELD),
        fieldTestId(LABEL_TIME),
      ])
      expect(field(LABEL_GRIND).props.returnKeyType).toBe('done')
      expect(field(LABEL_GRIND).props.submitBehavior).toBe('blurAndSubmit')
      expect(
        screen.getByTestId(SHOT_FORM_TEST_ID).props.keyboardDismissMode,
      ).toBe('interactive')
    } finally {
      focus.mockRestore()
    }
  })

  it('sends a comma decimal dose as dotted text', async () => {
    const { api, created } = fakeApi(catalog())
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), '18,5')
    await fireEvent.changeText(screen.getByLabelText(LABEL_YIELD), '36')
    await fireEvent.changeText(screen.getByLabelText(LABEL_TIME), '30')
    await fireEvent.changeText(screen.getByLabelText(LABEL_GRIND), GRIND_MARKER)
    await press(LOG)
    expect(created).toHaveLength(1)
    expect(created[0].dose).toBe('18.5')
  })

  it('shows the empty list until a shot is logged', async () => {
    const { api } = fakeApi(catalog({ shots: [] }))
    await renderApp(<App auth={signedIn} espresso={api} />)

    expect(screen.getByText(EMPTY_SHOTS)).toBeTruthy()
    expect(screen.getByRole('button', { name: LOG_SHOT })).toBeTruthy()
  })

  it('shows a loading indicator instead of the empty list while the first save refresh is pending', async () => {
    let resolveList: (page: ReturnType<typeof pageFrom>) => void = () => {}
    const listPending = new Promise<ReturnType<typeof pageFrom>>((resolve) => {
      resolveList = resolve
    })
    const { api, created } = fakeApi(catalog({ shots: [] }))
    let listCalls = 0
    const espresso: EspressoApi = {
      ...api,
      listShots: () => {
        listCalls += 1
        if (listCalls === 1) {
          return Promise.resolve({ items: [], total: 0, nextCursor: null })
        }
        return listPending
      },
    }
    await renderApp(<App auth={signedIn} espresso={espresso} />)
    expect(screen.getByText(EMPTY_SHOTS)).toBeTruthy()

    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await pickDate(LABEL_ROAST_DATE, '2026-05-01')
    await enterRecipe()
    await press(LOG)

    expect(created).toHaveLength(1)
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(screen.queryByText(EMPTY_SHOTS)).toBeNull()
    expect(screen.getByLabelText(LOADING_SHOTS)).toBeTruthy()

    await act(async () => {
      resolveList({
        items: [
          {
            id: 'shot-1',
            coffeeId: COFFEE,
            coffeeName: 'Ethiopia Guji',
            roasterName: null,
            grinderId: GRINDER,
            brewingDeviceId: ESP_DEVICE,
            roastDate: '2026-05-01',
            grindSetting: GRIND_MARKER,
            dose: '18',
            yield: '36',
            time: 30,
            sealed: false,
            isDialedIn: false,
          },
        ],
        total: 1,
        nextCursor: null,
      })
      await listPending
    })

    expect(screen.getByText(LOGGED_RECIPE)).toBeTruthy()
    expect(screen.queryByText(EMPTY_SHOTS)).toBeNull()
    expect(screen.queryByLabelText(LOADING_SHOTS)).toBeNull()
  })

  it('shows the empty list after a first-page refresh returns no shots', async () => {
    let resolveList: (page: ReturnType<typeof pageFrom>) => void = () => {}
    const listPending = new Promise<ReturnType<typeof pageFrom>>((resolve) => {
      resolveList = resolve
    })
    const { api, created } = fakeApi(catalog({ shots: [] }))
    let listCalls = 0
    const espresso: EspressoApi = {
      ...api,
      listShots: () => {
        listCalls += 1
        if (listCalls === 1) {
          return Promise.resolve({ items: [], total: 0, nextCursor: null })
        }
        return listPending
      },
    }
    await renderApp(<App auth={signedIn} espresso={espresso} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await pickDate(LABEL_ROAST_DATE, '2026-05-01')
    await enterRecipe()
    await press(LOG)

    expect(created).toHaveLength(1)
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(screen.queryByText(EMPTY_SHOTS)).toBeNull()
    expect(screen.getByLabelText(LOADING_SHOTS)).toBeTruthy()

    await act(async () => {
      resolveList({ items: [], total: 0, nextCursor: null })
      await listPending
    })

    expect(screen.getByText(EMPTY_SHOTS)).toBeTruthy()
    expect(screen.queryByLabelText(LOADING_SHOTS)).toBeNull()
  })

  it('names missing required fields without calling create', async () => {
    const { api, created } = fakeApi(catalog({ shots: [] }))
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(screen.getByText(EMPTY_SHOTS)).toBeTruthy()
    await openForm()

    await press(LOG)

    expect(screen.getByText(SELECT_COFFEE_ERROR)).toBeTruthy()
    expect(screen.getByText('Select a grinder')).toBeTruthy()
    expect(screen.getByText('Select a brewing device')).toBeTruthy()
    expect(screen.getAllByText('Enter a number')).toHaveLength(3)
    expect(screen.getByText('Enter a grind setting')).toBeTruthy()
    expect(created).toHaveLength(0)

    await fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), '18')
    expect(screen.getAllByText('Enter a number')).toHaveLength(2)
    expect(screen.getByText(SELECT_COFFEE_ERROR)).toBeTruthy()
  })

  it('puts each field error on its control and announces them on Log', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {})
    try {
      const { api } = fakeApi(catalog())
      await renderApp(<App auth={signedIn} espresso={api} />)
      await openForm()
      await fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), '1.2.3')
      await press(LOG)

      expect(
        screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)).props
          .accessibilityHint,
      ).toBe(SELECT_COFFEE_ERROR)
      expect(screen.getByLabelText(LABEL_DOSE).props.accessibilityHint).toBe(
        MUST_BE_A_NUMBER,
      )
      expect(screen.getByText(SELECT_COFFEE_ERROR)).toBeTruthy()
      expect(screen.getByText(MUST_BE_A_NUMBER)).toBeTruthy()
      expect(announce).toHaveBeenCalled()
      const announced = announce.mock.calls.at(-1)?.[0]
      expect(announced).toContain(SELECT_COFFEE_ERROR)
      expect(announced).toContain(MUST_BE_A_NUMBER)
    } finally {
      announce.mockRestore()
    }
  })

  it('clears only the coffee error when a coffee is selected', async () => {
    const { api } = fakeApi(catalog({ shots: [] }))
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await press(LOG)
    expect(screen.getByText(SELECT_COFFEE_ERROR)).toBeTruthy()
    expect(screen.getByText(SELECT_GRINDER_ERROR)).toBeTruthy()
    expect(screen.getByText(SELECT_DEVICE_ERROR)).toBeTruthy()

    await pickSelect(LABEL_COFFEE, COFFEE)
    expect(screen.queryByText(SELECT_COFFEE_ERROR)).toBeNull()
    expect(screen.getByText(SELECT_GRINDER_ERROR)).toBeTruthy()
    expect(screen.getByText(SELECT_DEVICE_ERROR)).toBeTruthy()
  })

  it('clears grinder and device errors when prefill fills them', async () => {
    const { api } = fakeApi(catalog())
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await press(LOG)
    expect(screen.getByText(SELECT_GRINDER_ERROR)).toBeTruthy()
    expect(screen.getByText(SELECT_DEVICE_ERROR)).toBeTruthy()

    await pickCoffee()
    expect(screen.queryByText(SELECT_COFFEE_ERROR)).toBeNull()
    expect(screen.queryByText(SELECT_GRINDER_ERROR)).toBeNull()
    expect(screen.queryByText(SELECT_DEVICE_ERROR)).toBeNull()
  })

  it('shows a sealed shot without its settings', async () => {
    const { api } = fakeApi(
      catalog({
        shots: [
          seedShot({
            sealed: true,
            grinderId: null,
            brewingDeviceId: null,
            grindSetting: null,
            dose: null,
            yield: null,
            time: null,
          }),
        ],
      }),
    )
    await renderApp(<App auth={signedIn} espresso={api} />)

    const list = screen.getByTestId('shot-list')
    expect(within(list).getByText('Ethiopia Guji')).toBeTruthy()
    expect(within(list).getByText(SEALED_SHOT)).toBeTruthy()
    expect(within(list).queryByText(/Grind/)).toBeNull()
  })

  it('surfaces the API error as-is when save is refused', async () => {
    const message = 'This Brew is Sealed. Subscribe to read and edit it again.'
    const { api } = fakeApi(catalog(), {
      create: () => {
        throw Object.assign(new Error(message), {
          data: { code: TRPC_FORBIDDEN },
        })
      },
    })
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(screen.getByRole('button', { name: LOG_SHOT })).toBeTruthy()
    await openForm()
    await pickCoffee()
    await enterRecipe('1.5')
    await press(LOG)

    expect(screen.getByText(message)).toBeTruthy()
    expect(screen.getByTestId(SHOT_FORM_TEST_ID)).toBeTruthy()
  })

  it('shows the fallback when save fails with a non-allowlisted code', async () => {
    const { api } = fakeApi(catalog(), {
      create: () => {
        throw Object.assign(new Error('{"issues":[{"code":"invalid_date"}]}'), {
          data: { code: TRPC_INTERNAL },
        })
      },
    })
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe('1.5')
    await press(LOG)

    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()
    expect(
      screen.queryByText('{"issues":[{"code":"invalid_date"}]}'),
    ).toBeNull()
    expect(screen.getByTestId(SHOT_FORM_TEST_ID)).toBeTruthy()
  })

  it('caps the grind setting and notes at their saved lengths', async () => {
    const { api } = fakeApi(catalog())
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()

    expect(screen.getByLabelText(LABEL_GRIND).props.maxLength).toBe(
      NAME_MAX_LENGTH,
    )
    expect(screen.getByLabelText(LABEL_NOTES).props.maxLength).toBe(
      NOTES_MAX_LENGTH,
    )
  })

  it('logs one shot when Log is pressed twice', async () => {
    const created: Array<ShotCreate> = []
    let resolveCreate: () => void = () => {}
    const initial = catalog()
    let shots = [...initial.shots]
    const createdShot = (input: ShotCreate): ShotRow => ({
      id: `shot-${created.length + 1}`,
      coffeeId: input.coffeeId,
      coffeeName: 'Ethiopia Guji',
      roasterName: null,
      grinderId: input.grinderId,
      brewingDeviceId: input.brewingDeviceId,
      roastDate: input.roastDate,
      grindSetting: input.grindSetting,
      dose: input.dose,
      yield: input.yield,
      time: input.time,
      sealed: false,
      isDialedIn: false,
    })
    const pending = new Promise<void>((resolve) => {
      resolveCreate = resolve
    })
    const api: EspressoApi = {
      ...pagingFor(() => shots),
      load: () =>
        Promise.resolve({ ...initial, shots: [...shots], total: shots.length }),
      create: (input) => {
        created.push(input)
        return pending
      },
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await fireEvent.press(screen.getByTestId(LOG_TEST_ID))
    await fireEvent.press(screen.getByTestId(LOG_TEST_ID))

    expect(created).toHaveLength(1)
    expect(screen.getByTestId(SHOT_FORM_TEST_ID)).toBeTruthy()

    await act(async () => {
      shots = [createdShot(created[0]), ...shots]
      resolveCreate()
      await pending
    })

    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(created).toHaveLength(1)
    expect(screen.getByText(LOGGED_RECIPE)).toBeTruthy()
  })

  it('returns to the list without saving when Back is pressed', async () => {
    const { api, created } = fakeApi(catalog())
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(screen.getByRole('button', { name: LOG_SHOT })).toBeTruthy()
    await openForm()

    await press(BACK)

    expect(screen.getByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(created).toHaveLength(0)
  })

  it('returns to the list after a save even if reload fails', async () => {
    let loads = 0
    const { api, created } = fakeApi(catalog(), {
      load: (next) => {
        loads += 1
        if (loads > 1) throw new Error('Network request failed')
        return next
      },
    })
    let listCalls = 0
    const espresso: EspressoApi = {
      ...api,
      listShots: (cursor) => {
        listCalls += 1
        if (listCalls === 1) return api.listShots(cursor)
        return Promise.reject(new Error('Network request failed'))
      },
    }
    await renderApp(<App auth={signedIn} espresso={espresso} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)

    expect(created).toHaveLength(1)
    expect(screen.getByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(await screen.findByText(ERROR_LOAD_FAILED)).toBeTruthy()
    expect(screen.queryByTestId(SHOT_FORM_TEST_ID)).toBeNull()
  })

  it('retries a failed load without showing an empty list', async () => {
    let fail = true
    const { api } = fakeApi(catalog({ shots: [] }), {
      load: (next) => {
        if (fail) {
          fail = false
          throw new Error('Network request failed')
        }
        return next
      },
    })
    await renderApp(<App auth={signedIn} espresso={api} />)

    expect(screen.getByText(ERROR_LOAD_FAILED)).toBeTruthy()
    expect(screen.queryByText(EMPTY_SHOTS)).toBeNull()

    await press(TRY_AGAIN)

    expect(screen.getByText(EMPTY_SHOTS)).toBeTruthy()
    expect(screen.queryByText(ERROR_LOAD_FAILED)).toBeNull()
  })

  it('clears the load error when a retry is in flight', async () => {
    let resolveRetry: (value: EspressoCatalog) => void = () => {}
    let loads = 0
    const empty = catalog({ shots: [] })
    const api: EspressoApi = {
      ...pagingFor(() => empty.shots),
      load: async () => {
        loads += 1
        if (loads === 1) throw new Error('Network request failed')
        return new Promise<EspressoCatalog>((resolve) => {
          resolveRetry = resolve
        })
      },
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)

    expect(screen.getByText(ERROR_LOAD_FAILED)).toBeTruthy()
    await press(TRY_AGAIN)

    expect(screen.queryByText(ERROR_LOAD_FAILED)).toBeNull()
    expect(screen.queryByRole('button', { name: TRY_AGAIN })).toBeNull()
    expect(screen.queryByText(EMPTY_SHOTS)).toBeNull()
    expect(screen.getByLabelText(LOADING_SHOTS)).toBeTruthy()

    resolveRetry(empty)
    expect(await screen.findByText(EMPTY_SHOTS)).toBeTruthy()
    expect(screen.queryByText(ERROR_LOAD_FAILED)).toBeNull()
  })

  it('filters coffee options in the picker by search', async () => {
    const kenya = '00000000-0000-4000-8000-000000000099'
    const { api } = fakeApi(
      catalog({
        coffees: [
          { id: COFFEE, name: 'Ethiopia Guji' },
          { id: kenya, name: 'Kenya AA' },
        ],
      }),
    )
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await fireEvent.press(screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)))

    expect(screen.getByTestId(selectOptionTestId(COFFEE))).toBeTruthy()
    expect(screen.getByTestId(selectOptionTestId(kenya))).toBeTruthy()

    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId(LABEL_COFFEE)),
      'Kenya',
    )

    expect(screen.queryByTestId(selectOptionTestId(COFFEE))).toBeNull()
    expect(screen.getByTestId(selectOptionTestId(kenya))).toBeTruthy()
  })

  it('distinguishes same-named coffees by roaster and option id', async () => {
    const sey = '00000000-0000-4000-8000-000000000011'
    const heart = '00000000-0000-4000-8000-000000000012'
    const { api } = fakeApi(
      catalog({
        coffees: [
          {
            id: sey,
            name: 'Ethiopia Guji',
            label: 'Ethiopia Guji · Sey',
            detail: 'Sey',
          },
          {
            id: heart,
            name: 'Ethiopia Guji',
            label: 'Ethiopia Guji · Heart',
            detail: 'Heart',
          },
        ],
        shots: [],
      }),
    )
    const loadPrefill = jest.spyOn(api, 'loadPrefill')
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await fireEvent.press(screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)))

    expect(screen.getByLabelText('Ethiopia Guji · Sey')).toBeTruthy()
    expect(screen.getByLabelText('Ethiopia Guji · Heart')).toBeTruthy()
    for (const [id, roaster] of [
      [sey, 'Sey'],
      [heart, 'Heart'],
    ]) {
      const option = within(screen.getByTestId(selectOptionTestId(id)))
      expect(option.getByText('Ethiopia Guji')).toBeTruthy()
      expect(option.getByText(roaster)).toBeTruthy()
    }
    expect(screen.queryByTestId(selectOptionTestId('Ethiopia Guji'))).toBeNull()

    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId(LABEL_COFFEE)),
      'Heart',
    )

    expect(screen.queryByTestId(selectOptionTestId(sey))).toBeNull()
    expect(screen.getByTestId(selectOptionTestId(heart))).toBeTruthy()

    // The option named Heart selects Heart's coffee.
    await fireEvent.press(screen.getByLabelText('Ethiopia Guji · Heart'))
    expect(loadPrefill).toHaveBeenLastCalledWith(heart)
  })

  it('keeps the focused recipe field above the keyboard with scroll insets on iOS', async () => {
    const keyboardListeners = jest.spyOn(Keyboard, 'addListener')
    try {
      const { api } = fakeApi(catalog())
      await renderApp(<App auth={signedIn} espresso={api} />)
      await openForm()
      await fireEvent(screen.getByTestId(fieldTestId(LABEL_DOSE)), 'focus')

      expect(
        screen.getByTestId(SHOT_FORM_TEST_ID).props
          .automaticallyAdjustKeyboardInsets,
      ).toBe(true)
      expect(
        await raiseKeyboardOver(SHOT_FORM_KEYBOARD_TEST_ID, keyboardListeners),
      ).toBeUndefined()
    } finally {
      keyboardListeners.mockRestore()
    }
  })

  it('pads the recipe fields over the keyboard on Android', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android')
    const keyboardListeners = jest.spyOn(Keyboard, 'addListener')
    try {
      const { api } = fakeApi(catalog())
      await renderApp(<App auth={signedIn} espresso={api} />)
      await openForm()
      await fireEvent(screen.getByTestId(fieldTestId(LABEL_DOSE)), 'focus')

      expect(
        screen.getByTestId(SHOT_FORM_TEST_ID).props.keyboardDismissMode,
      ).toBe('on-drag')
      expect(
        await raiseKeyboardOver(SHOT_FORM_KEYBOARD_TEST_ID, keyboardListeners),
      ).toBe(300)
    } finally {
      keyboardListeners.mockRestore()
      platform.restore()
    }
  })

  it('wraps the picker sheet in padding keyboard avoidance', async () => {
    const keyboardListeners = jest.spyOn(Keyboard, 'addListener')
    try {
      const { api } = fakeApi(catalog())
      const view = await renderApp(<App auth={signedIn} espresso={api} />)
      await openForm()
      await fireEvent.press(
        screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)),
      )

      const search = screen.getByTestId(selectSearchTestId(LABEL_COFFEE))
      await fireEvent(search, 'focus')

      // Jest runs as iOS; src/ui/select-sheet-keyboard.test.tsx covers Android.
      expect(
        await raiseKeyboardOver(
          selectKeyboardTestId(LABEL_COFFEE),
          keyboardListeners,
        ),
      ).toBe(300)
      expect(screen.getByTestId(selectSheetTestId(LABEL_COFFEE))).toBeTruthy()

      const pickerDest = process.env.VERIFY_MOBILE_PICKER_KEYBOARD_ARTIFACTS
      if (pickerDest) writeHostTreeArtifacts(view, pickerDest)
    } finally {
      keyboardListeners.mockRestore()
    }
  })

  it('names the coffee trigger with the selected option', async () => {
    const { api } = fakeApi(catalog())
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()

    expect(
      screen.getByLabelText(
        selectTriggerA11yLabel(LABEL_COFFEE, 'Select Coffee'),
      ),
    ).toBeTruthy()

    await pickCoffee()

    expect(
      screen.getByLabelText(
        selectTriggerA11yLabel(LABEL_COFFEE, 'Ethiopia Guji'),
      ),
    ).toBeTruthy()
  })

  it('clears the save error when a field is edited', async () => {
    const message = 'This Brew is Sealed. Subscribe to read and edit it again.'
    const { api } = fakeApi(catalog(), {
      create: () => {
        throw Object.assign(new Error(message), {
          data: { code: TRPC_FORBIDDEN },
        })
      },
    })
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe('1.5')
    await press(LOG)

    expect(screen.getByText(message)).toBeTruthy()

    await fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), '17')

    expect(screen.queryByText(message)).toBeNull()
    expect(screen.getByTestId(SHOT_FORM_TEST_ID)).toBeTruthy()
  })

  it('clears the save error when Coffee is changed', async () => {
    const kenya = '00000000-0000-4000-8000-000000000099'
    const message = 'This Brew is Sealed. Subscribe to read and edit it again.'
    const { api } = fakeApi(
      catalog({
        coffees: [
          { id: COFFEE, name: 'Ethiopia Guji' },
          { id: kenya, name: 'Kenya AA' },
        ],
      }),
      {
        create: () => {
          throw Object.assign(new Error(message), {
            data: { code: TRPC_FORBIDDEN },
          })
        },
      },
    )
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe('1.5')
    await press(LOG)

    expect(screen.getByText(message)).toBeTruthy()

    await pickSelect(LABEL_COFFEE, kenya)

    expect(screen.queryByText(message)).toBeNull()
    expect(screen.getByTestId(SHOT_FORM_TEST_ID)).toBeTruthy()
  })

  it('does not leave the form when Back is pressed during save', async () => {
    const created: Array<ShotCreate> = []
    let resolveCreate: () => void = () => {}
    const initial = catalog()
    let shots = [...initial.shots]
    const pending = new Promise<void>((resolve) => {
      resolveCreate = resolve
    })
    const api: EspressoApi = {
      ...pagingFor(() => shots),
      load: () =>
        Promise.resolve({ ...initial, shots: [...shots], total: shots.length }),
      create: (input) => {
        created.push(input)
        return pending
      },
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await fireEvent.press(screen.getByTestId(LOG_TEST_ID))

    expect(screen.getByRole('button', { name: BACK })).toBeDisabled()
    await fireEvent.press(screen.getByRole('button', { name: BACK }))
    expect(screen.getByTestId(SHOT_FORM_TEST_ID)).toBeTruthy()
    expect(screen.queryByTestId(SHOT_LIST_TEST_ID)).toBeNull()

    await act(async () => {
      shots = [
        {
          id: 'shot-new',
          coffeeId: created[0].coffeeId,
          coffeeName: 'Ethiopia Guji',
          roasterName: null,
          grinderId: created[0].grinderId,
          brewingDeviceId: created[0].brewingDeviceId,
          roastDate: created[0].roastDate,
          grindSetting: created[0].grindSetting,
          dose: created[0].dose,
          yield: created[0].yield,
          time: created[0].time,
          sealed: false,
          isDialedIn: false,
        },
        ...shots,
      ]
      resolveCreate()
      await pending
    })

    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(screen.getByText(LOGGED_RECIPE)).toBeTruthy()
  })

  it('keeps the user on the form while a save is pending', async () => {
    const api: EspressoApi = {
      ...fakeApi(catalog()).api,
      create: () => new Promise<void>(() => {}),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    expect(backSwipeEnabled(screen)).toBe(true)
    await fireEvent.press(screen.getByTestId(LOG_TEST_ID))

    expect(screen.queryByTestId(SIGN_OUT_TEST_ID)).toBeNull()
    expect(backSwipeEnabled(screen)).toBe(false)
  })

  it('keeps Sign Out off when a link leaves the form mid-save', async () => {
    const signOut = jest.fn(async () => {})
    const api: EspressoApi = {
      ...fakeApi(catalog()).api,
      create: () => new Promise<void>(() => {}),
    }
    await renderApp(<App auth={{ ...signedIn, signOut }} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await fireEvent.press(screen.getByTestId(LOG_TEST_ID))

    await act(() => router.navigate('/account'))
    expect(screen.getByTestId(SIGN_OUT_TEST_ID)).toBeDisabled()
    await fireEvent.press(screen.getByTestId(SIGN_OUT_TEST_ID))
    expect(signOut).not.toHaveBeenCalled()
  })

  it('holds Log and hardware back until the parent renders busy', async () => {
    // busy stays false here, as it does between a press and the parent's render.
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
      const onSubmit = jest.fn()
      const onBack = jest.fn()
      await renderWithPicker(
        <ShotForm
          dialedIn={idleDialedInApi}
          userId={ADA_ID}
          catalog={catalog()}
          unresolvedSaves={new Map()}
          idempotencyKeys={new Map()}
          busy={false}
          error={null}
          onBack={onBack}
          onClearError={() => {}}
          onSubmit={onSubmit}
          loadPrefill={() => Promise.resolve(seedShot())}
        />,
        { wrapper: QueryProvider },
      )
      await pickCoffee()
      await enterRecipe()
      await fireEvent.press(screen.getByTestId(LOG_TEST_ID))
      await fireEvent.press(screen.getByTestId(LOG_TEST_ID))
      const handled = live.toReversed().some((listener) => listener())

      expect(onSubmit).toHaveBeenCalledTimes(1)
      expect(handled).toBe(true)
      expect(onBack).not.toHaveBeenCalled()
    } finally {
      addListener.mockRestore()
    }
  })

  it('does not go back on hardware back during save', () => {
    const onBack = jest.fn()
    expect(consumeHardwareBack(true, onBack)).toBe(true)
    expect(onBack).not.toHaveBeenCalled()
  })

  it('goes back on hardware back when nothing is pending', () => {
    const onBack = jest.fn()
    expect(consumeHardwareBack(false, onBack)).toBe(true)
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('reloads the catalog when the signed-in user changes, even if the api object does not', async () => {
    let owner = ADA_ID
    const shotsForOwner = () =>
      owner === ADA_ID
        ? [seedShot({ coffeeName: 'Ada House' })]
        : [seedShot({ coffeeName: 'Alan House' })]
    const api: EspressoApi = {
      ...pagingFor(shotsForOwner),
      load: () => Promise.resolve(catalog({ shots: shotsForOwner() })),
      create: async () => {},
    }
    const view = await renderApp(<App auth={signedIn} espresso={api} />)
    expect(await screen.findByText('Ada House')).toBeTruthy()

    owner = ALAN_ID
    await view.rerender(
      <App
        auth={{
          ...signedIn,
          session: {
            user: {
              id: ALAN_ID,
              name: 'Ada Lovelace',
              email: 'alan@example.com',
            },
          },
        }}
        espresso={api}
      />,
    )

    expect(await screen.findByText('Alan House')).toBeTruthy()
    expect(screen.queryByText('Ada House')).toBeNull()
  })

  it('does not apply a previous user load after the signed-in user changes', async () => {
    let resolveAda: (catalog: EspressoCatalog) => void = () => {}
    const adaLoad = new Promise<EspressoCatalog>((resolve) => {
      resolveAda = resolve
    })
    let owner = ADA_ID
    // Distinct grinders, so a late equipment load shows in the form.
    const adaGrinder = '00000000-0000-4000-8000-0000000000a1'
    const adaCatalog = catalog({
      grinders: [{ id: adaGrinder, name: 'Ada Grinder' }],
      shots: [seedShot({ coffeeName: 'Ada House' })],
    })
    const alanCatalog = catalog({
      shots: [seedShot({ coffeeName: 'Alan House' })],
    })
    const api: EspressoApi = {
      ...pagingFor(() =>
        owner === ADA_ID ? adaCatalog.shots : alanCatalog.shots,
      ),
      load: () => (owner === ADA_ID ? adaLoad : Promise.resolve(alanCatalog)),
      create: async () => {},
    }
    const view = await renderApp(
      <SignedInHome
        userId={ADA_ID}
        name="Ada Lovelace"
        espresso={api}
        onSignOut={() => {}}
      />,
    )

    owner = ALAN_ID
    await view.rerender(
      <SignedInHome
        userId={ALAN_ID}
        name="Ada Lovelace"
        espresso={api}
        onSignOut={() => {}}
      />,
    )
    expect(await screen.findByText('Alan House')).toBeTruthy()

    await act(async () => {
      resolveAda(adaCatalog)
      await adaLoad
    })

    expect(screen.getByText('Alan House')).toBeTruthy()
    expect(screen.queryByText('Ada House')).toBeNull()
    await openForm()
    await fireEvent.press(
      screen.getByTestId(selectTriggerTestId(LABEL_GRINDER)),
    )
    expect(screen.getByTestId(selectOptionTestId(GRINDER))).toBeTruthy()
    expect(screen.queryByTestId(selectOptionTestId(adaGrinder))).toBeNull()
  })

  it('does not hand a pending save to the next signed-in user', async () => {
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog()),
      loadPrefill: () => Promise.resolve(seedShot()),
      // Ada's save never answers.
      create: () => new Promise(() => {}),
    }
    const view = await renderApp(
      <SignedInHome
        userId={ADA_ID}
        name="Ada Lovelace"
        espresso={api}
        onSignOut={() => {}}
      />,
    )
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(await screen.findByText(LOGGING)).toBeTruthy()

    await view.rerender(
      <SignedInHome
        userId={ALAN_ID}
        name="Alan Turing"
        espresso={api}
        onSignOut={() => {}}
      />,
    )
    // Alan starts on his own list, not on Ada's busy form.
    expect(screen.queryByTestId(SHOT_FORM_TEST_ID)).toBeNull()
    await openForm()
    expect(screen.queryByText(LOGGING)).toBeNull()
    expect(screen.getByText(LOG)).toBeTruthy()
  })

  it('loads more after the signed-in user changes during a pending refresh', async () => {
    const adaAll = Array.from({ length: 25 }, (_, index) =>
      seedShot({
        id: `ada-${index}`,
        coffeeName: `Ada ${index}`,
      }),
    )
    const alanAll = Array.from({ length: 25 }, (_, index) =>
      seedShot({
        id: `alan-${index}`,
        coffeeName: `Alan ${index}`,
      }),
    )
    let owner = ADA_ID
    let adaFirstPages = 0
    const cursors: Array<EspressoShotCursor | null | undefined> = []
    const api: EspressoApi = {
      load: () =>
        Promise.resolve(
          catalog({
            shots: (owner === ADA_ID ? adaAll : alanAll).slice(0, 20),
          }),
        ),
      listShots: (cursor) => {
        cursors.push(cursor)
        if (owner === ADA_ID && !cursor) {
          adaFirstPages += 1
          if (adaFirstPages === 1) {
            return Promise.resolve(pageFrom(adaAll, cursor))
          }
          return new Promise(() => {})
        }
        return Promise.resolve(
          pageFrom(owner === ADA_ID ? adaAll : alanAll, cursor),
        )
      },
      loadPrefill: () => Promise.resolve(seedShot()),
      create: async () => {},
    }
    const view = await renderApp(
      <SignedInHome
        userId={ADA_ID}
        name="Ada Lovelace"
        espresso={api}
        onSignOut={() => {}}
      />,
    )
    expect(screen.getByText('Ada 0')).toBeTruthy()

    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(cursors).toEqual([undefined, undefined])

    owner = ALAN_ID
    await view.rerender(
      <SignedInHome
        userId={ALAN_ID}
        name="Ada Lovelace"
        espresso={api}
        onSignOut={() => {}}
      />,
    )
    expect(await screen.findByText('Alan 0')).toBeTruthy()
    expect(screen.queryByText('Ada 0')).toBeNull()

    await fireEvent(screen.getByTestId(SHOT_LIST_TEST_ID), 'onEndReached')
    await waitFor(() => expect(cursors).toContain(pageCursor('alan-19')))
  })

  it('does not edit fields or open the coffee picker while a save is in flight', async () => {
    let resolveCreate: () => void = () => {}
    const pending = new Promise<void>((resolve) => {
      resolveCreate = resolve
    })
    const api: EspressoApi = {
      ...pagingFor(() => catalog().shots),
      load: () => Promise.resolve(catalog()),
      create: () => pending,
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await fireEvent.press(screen.getByTestId(LOG_TEST_ID))

    expect(screen.getByLabelText(LABEL_DOSE)).toBeDisabled()
    expect(screen.getByTestId(selectTriggerTestId(LABEL_COFFEE))).toBeDisabled()

    await fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), '99')
    expect(screen.getByDisplayValue('18')).toBeTruthy()
    expect(screen.queryByDisplayValue('99')).toBeNull()

    await fireEvent.press(screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)))
    expect(screen.queryByTestId(selectSheetTestId(LABEL_COFFEE))).toBeNull()

    await act(async () => {
      resolveCreate()
      await pending
    })
  })

  it('shows welcome while a catalog load is still in flight', async () => {
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => new Promise(() => {}),
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(screen.getByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(screen.getByLabelText(LOADING_SHOTS)).toBeTruthy()
    expect(screen.queryByText(EMPTY_SHOTS)).toBeNull()
    expect(screen.getByTestId(LOG_SHOT_TEST_ID)).toBeDisabled()
  })

  it('keeps loaded history when only the equipment load fails', async () => {
    const api: EspressoApi = {
      ...pagingFor(() => [seedShot({ coffeeName: 'Ada House' })]),
      load: () => Promise.reject(new Error('Network request failed')),
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(await screen.findByText('Ada House')).toBeTruthy()
    expect(screen.getByText(ERROR_LOAD_FAILED)).toBeTruthy()
    expect(screen.getByTestId(LOG_SHOT_TEST_ID)).toBeDisabled()
  })

  it('pages history from Load more while the equipment load is pending', async () => {
    const all = Array.from({ length: 25 }, (_, i) =>
      seedShot({ id: `shot-${i}`, coffeeName: `Coffee ${i}` }),
    )
    const cursors: Array<unknown> = []
    const api: EspressoApi = {
      ...pagingFor(() => all),
      listShots: (cursor) => {
        cursors.push(cursor)
        return Promise.resolve(pageFrom(all, cursor))
      },
      load: () => new Promise(() => {}),
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(await screen.findByText('Coffee 0')).toBeTruthy()

    await press(LOAD_MORE_SHOTS)
    await waitFor(() => expect(cursors).toHaveLength(2))
    await showAllRows()
    expect(await screen.findByText('Coffee 24')).toBeTruthy()
    expect(cursors).toHaveLength(2)
    expect(screen.getByTestId(LOG_SHOT_TEST_ID)).toBeDisabled()
  })

  it('retries a lost create with the same key and does not duplicate the shot', async () => {
    const stored: Array<ShotRow> = []
    const keys: Array<string> = []
    const sent: Array<ShotCreate> = []
    let creates = 0
    const api: EspressoApi = {
      ...pagingFor(() => stored),
      load: () => Promise.resolve(catalog({ shots: [...stored] })),
      loadPrefill: (coffeeId) =>
        Promise.resolve(
          stored.find((shot) => shot.coffeeId === coffeeId && !shot.sealed) ??
            seedShot(),
        ),
      create: (input) =>
        Promise.resolve().then(() => {
          keys.push(input.idempotencyKey)
          sent.push(input)
          creates += 1
          if (stored.length === 0) {
            stored.push(
              seedShot({
                id: 'shot-saved',
                grindSetting: GRIND_MARKER,
                dose: input.dose,
                yield: input.yield,
                time: input.time,
              }),
            )
          }
          if (creates === 1) throw new Error('Network request failed')
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()
    await press(LOG)

    expect(keys).toHaveLength(2)
    expect(keys[0]).toBe(keys[1])
    // The API refuses a replay whose fields differ (roast date included), so
    // the retry must send exactly what the lost create sent.
    expect(sent[1]).toEqual(sent[0])
    expect(
      await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-saved`),
    ).toBeTruthy()
    expect(screen.getAllByText('Ethiopia Guji')).toHaveLength(1)
  })

  // The lost create commits; then another device logs a newer shot of the
  // coffee with another roast date, which a fresh lookup would prefill.
  const lostThenNewerElsewhere = () => {
    const sent: Array<ShotCreate> = []
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog()),
      loadPrefill: () =>
        Promise.resolve(
          sent.length === 0
            ? seedShot()
            : seedShot({ id: 'shot-elsewhere', roastDate: '2026-05-02' }),
        ),
      create: (input) =>
        Promise.resolve().then(() => {
          sent.push(input)
          if (sent.length === 1) throw new Error('Network request failed')
        }),
    }
    return { api, sent }
  }

  it('retries a lost create as sent after the coffee is picked again', async () => {
    const { api, sent } = lostThenNewerElsewhere()
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()

    await pickSelect(LABEL_COFFEE, COFFEE)
    await act(async () => {})
    await press(LOG)
    expect(sent).toHaveLength(2)
    expect(sent[1]).toEqual(sent[0])
  })

  it('retries a lost create as sent after Back and the same recipe again', async () => {
    const { api, sent } = lostThenNewerElsewhere()
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()
    await press(BACK)

    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await act(async () => {})
    await enterRecipe()
    await press(LOG)
    expect(sent).toHaveLength(2)
    expect(sent[1]).toEqual(sent[0])
  })

  it('gives a refilled draft no save sent its own key', async () => {
    const sent: Array<ShotCreate> = []
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog()),
      loadPrefill: () => Promise.resolve(null),
      create: (input) =>
        Promise.resolve().then(() => {
          sent.push(input)
          throw new Error('Network request failed')
        }),
    }
    const dose = (value: string) =>
      fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), value)
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await enterRecipe()
    // Lost saves: A at 18 g with no roast date, then B at 19 g on May 3.
    await press(LOG)
    await dose('19')
    await pickDate(LABEL_ROAST_DATE, '2026-05-03')
    await press(LOG)
    // Back to A's draft; picking the coffee again fills B's roast date.
    await dose('18')
    await clearDate(LABEL_ROAST_DATE)
    await pickSelect(LABEL_COFFEE, COFFEE)
    await act(async () => {})
    expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate('2026-05-03'))

    // A draft no save sent replays neither key: under A's the API refuses it.
    await press(LOG)
    expect(sent).toHaveLength(3)
    expect(sent[2].roastDate).toBe('2026-05-03')
    expect(sent[2].idempotencyKey).not.toBe(sent[0].idempotencyKey)
    expect(sent[2].idempotencyKey).not.toBe(sent[1].idempotencyKey)
  })

  it('saves a new shot on the next Log after its key turns out deleted', async () => {
    const keys: Array<string> = []
    const { api, created } = fakeApi(catalog(), {
      create: (input) => {
        keys.push(input.idempotencyKey)
        if (keys.length === 1) {
          throw Object.assign(new Error(SHOT_IDEMPOTENCY_DELETED), {
            data: { code: TRPC_CONFLICT },
          })
        }
        created.push(input)
      },
    })
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(screen.getByText(SHOT_IDEMPOTENCY_DELETED)).toBeTruthy()
    expect(keys).toHaveLength(1)

    await press(LOG)
    expect(keys).toHaveLength(2)
    expect(keys[1]).not.toBe(keys[0])
    expect(created).toHaveLength(1)
  })

  it('replays a lost create after Back and uses a new key once it saves', async () => {
    const keys: Array<string> = []
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog()),
      loadPrefill: () => Promise.resolve(seedShot()),
      create: (input) =>
        Promise.resolve().then(() => {
          keys.push(input.idempotencyKey)
          if (keys.length === 1) throw new Error('Network request failed')
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()
    await press(BACK)

    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()

    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()

    expect(keys).toHaveLength(3)
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[0])
  })

  it('keeps a lost save key after another recipe saves', async () => {
    const keys: Array<string> = []
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog()),
      loadPrefill: () => Promise.resolve(seedShot()),
      create: (input) =>
        Promise.resolve().then(() => {
          keys.push(input.idempotencyKey)
          if (keys.length === 1) throw new Error('Network request failed')
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()
    await press(BACK)

    await openForm()
    await pickCoffee()
    await enterRecipe('other grind')
    await press(LOG)
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()

    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()

    expect(keys).toHaveLength(3)
    expect(keys[1]).not.toBe(keys[0])
    expect(keys[2]).toBe(keys[0])
  })

  it('loads the next page when the list reaches the end', async () => {
    const all = Array.from({ length: 25 }, (_, index) =>
      seedShot({
        id: `shot-${index}`,
        coffeeName: `Coffee ${index}`,
      }),
    )
    const cursors: Array<EspressoShotCursor | null | undefined> = []
    const api: EspressoApi = {
      ...pagingFor(() => all),
      load: () => Promise.resolve(catalog({ shots: all.slice(0, 20) })),
      listShots: (cursor) => {
        cursors.push(cursor)
        return Promise.resolve(pageFrom(all, cursor))
      },
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(screen.getByText('Coffee 0')).toBeTruthy()
    expect(screen.queryByText('Coffee 20')).toBeNull()

    await fireEvent(screen.getByTestId(SHOT_LIST_TEST_ID), 'onEndReached')
    await waitFor(() => expect(cursors).toContain(pageCursor('shot-19')))
    expect(cursors).not.toContain('shot-19')
    expect(screen.queryByLabelText(LOADING_MORE_SHOTS)).toBeNull()
    await showAllRows()
    await waitFor(() =>
      expect(
        screen.getByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-20`),
      ).toBeTruthy(),
    )
    for (const index of [20, 21, 22, 23, 24]) {
      expect(
        screen.getByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-${index}`),
      ).toBeTruthy()
      expect(screen.getByText(`Coffee ${index}`)).toBeTruthy()
    }

    // The form opens over the list, so Back finds it as it was, both pages in.
    const fetched = cursors.length
    await openForm()
    await press(BACK)
    expect(screen.getByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-0`)).toBeTruthy()
    expect(screen.getByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-20`)).toBeTruthy()
    expect(cursors).toHaveLength(fetched)
  })

  it('prefills from the coffee query even when that shot is not on the first page', async () => {
    // Twenty newer shots of another coffee fill page one; the chosen
    // coffee's shot is the 21st, on page two.
    const all = [
      ...Array.from({ length: 20 }, (_, index) =>
        seedShot({
          id: `shot-b-${index}`,
          coffeeId: COFFEE_B,
          coffeeName: 'Colombia Huila',
          grinderId: GRINDER_B,
          roastDate: null,
        }),
      ),
      seedShot({ id: 'shot-old' }),
    ]
    const cursors: Array<EspressoShotCursor | null | undefined> = []
    const prefillFor: Array<string> = []
    const paging = pagingFor(() => all)
    const api: EspressoApi = {
      load: () => Promise.resolve(catalog({ shots: all.slice(0, 20) })),
      listShots: (cursor) => {
        cursors.push(cursor)
        return paging.listShots(cursor)
      },
      loadPrefill: (coffeeId) => {
        prefillFor.push(coffeeId)
        return paging.loadPrefill(coffeeId)
      },
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    // The Maestro flow waits on the value id alone, so a placeholder must not
    // carry it.
    expect(screen.queryByTestId(selectValueTestId(LABEL_GRINDER))).toBeNull()
    await pickCoffee()
    expect(
      screen.getByTestId(selectValueTestId(LABEL_GRINDER)),
    ).toHaveTextContent('Niche Zero')
    expect(
      screen.getByLabelText(selectTriggerA11yLabel(LABEL_DEVICE, 'Linea Mini')),
    ).toBeTruthy()
    expect(prefillFor).toEqual([COFFEE])
    // The coffee's own lookup, not a walk through the history pages.
    expect(cursors.filter((cursor) => cursor != null)).toEqual([])
  })

  it('closes an unsaved calendar when another coffee is chosen, so its day cannot be saved to the new coffee', async () => {
    const { api } = fakeApi(
      catalog({
        coffees: [
          { id: COFFEE, name: 'Ethiopia Guji' },
          { id: COFFEE_B, name: 'Colombia Huila' },
        ],
        shots: [],
      }),
    )
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await fireEvent.press(
      screen.getByTestId(dateTriggerTestId(LABEL_ROAST_DATE)),
    )
    await fireEvent(
      screen.getByTestId(datePickerTestId(LABEL_ROAST_DATE)),
      'change',
      {
        nativeEvent: {
          timestamp: new Date(2026, 0, 1).getTime(),
          utcOffset: 0,
        },
      },
    )

    await pickSelect(LABEL_COFFEE, COFFEE_B)

    expect(screen.queryByTestId(datePickerTestId(LABEL_ROAST_DATE))).toBeNull()
    expect(shownDate(LABEL_ROAST_DATE)).toBe(SELECT_ROAST_DATE)
  })

  it('clears a roast date error when another coffee is chosen', async () => {
    const now = new Date()
    const afterToday = calendarDateFromLocalDate(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2, 12),
    )
    const { api, created } = fakeApi(
      catalog({
        coffees: [
          { id: COFFEE, name: 'Ethiopia Guji' },
          { id: COFFEE_B, name: 'Colombia Huila' },
        ],
        shots: [seedShot({ roastDate: afterToday })],
      }),
    )
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await waitFor(() =>
      expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate(afterToday)),
    )
    await enterRecipe()
    await press(LOG)
    expect(screen.getByText(ROAST_DATE_AFTER_BREW)).toBeTruthy()

    await pickSelect(LABEL_COFFEE, COFFEE_B)

    expect(shownDate(LABEL_ROAST_DATE)).toBe(SELECT_ROAST_DATE)
    expect(screen.queryByText(ROAST_DATE_AFTER_BREW)).toBeNull()
    expect(created).toHaveLength(0)
  })

  it('clears the previous coffee’s roast date as soon as another coffee is chosen', async () => {
    let resolveB: (shot: ShotRow | null) => void = () => {}
    const pendingB = new Promise<ShotRow | null>((resolve) => {
      resolveB = resolve
    })
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () =>
        Promise.resolve(
          catalog({
            coffees: [
              { id: COFFEE, name: 'Ethiopia Guji' },
              { id: COFFEE_B, name: 'Colombia Huila' },
            ],
            grinders: [
              { id: GRINDER, name: 'Niche Zero' },
              { id: GRINDER_B, name: 'P64' },
            ],
          }),
        ),
      loadPrefill: (coffeeId) => {
        if (coffeeId === COFFEE_B) return pendingB
        return Promise.resolve(seedShot())
      },
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate('2026-05-01'))

    await pickSelect(LABEL_COFFEE, COFFEE_B)
    expect(shownDate(LABEL_ROAST_DATE)).not.toBe(
      formatCalendarDate('2026-05-01'),
    )
    expect(shownDate(LABEL_ROAST_DATE)).toBe(SELECT_ROAST_DATE)
    expect(
      screen.queryByLabelText(
        selectTriggerA11yLabel(LABEL_GRINDER, 'Niche Zero'),
      ),
    ).toBeNull()
    expect(
      screen.getByLabelText(
        selectTriggerA11yLabel(LABEL_GRINDER, SELECT_GRINDER),
      ),
    ).toBeTruthy()

    await act(async () => {
      resolveB(
        seedShot({
          coffeeId: COFFEE_B,
          coffeeName: 'Colombia Huila',
          roastDate: '2026-04-01',
          grinderId: GRINDER_B,
        }),
      )
      await pendingB
    })
    await waitFor(() =>
      expect(shownDate(LABEL_ROAST_DATE)).toBe(
        formatCalendarDate('2026-04-01'),
      ),
    )
  })

  it('keeps a roast date typed while prefill is still loading', async () => {
    let resolvePrefill: (shot: ShotRow | null) => void = () => {}
    const pending = new Promise<ShotRow | null>((resolve) => {
      resolvePrefill = resolve
    })
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog()),
      loadPrefill: () => pending,
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await pickDate(LABEL_ROAST_DATE, '2026-06-15')
    expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate('2026-06-15'))

    await act(async () => {
      resolvePrefill(seedShot())
      await pending
    })
    expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate('2026-06-15'))
    expect(shownDate(LABEL_ROAST_DATE)).not.toBe(
      formatCalendarDate('2026-05-01'),
    )
  })

  it('keeps a dose edit made in the same tick the prefill lands', async () => {
    let resolvePrefill: (shot: ShotRow | null) => void = () => {}
    const pending = new Promise<ShotRow | null>((resolve) => {
      resolvePrefill = resolve
    })
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog()),
      loadPrefill: () => pending,
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)

    const { onChangeText } = screen.getByLabelText(LABEL_DOSE).props
    await act(async () => {
      onChangeText('19')
      resolvePrefill(seedShot())
      await pending
    })
    expect(screen.getByDisplayValue('19')).toBeTruthy()
    expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate('2026-05-01'))
  })

  it('keeps a chosen grinder and still prefills roast date and device', async () => {
    let resolvePrefill: (shot: ShotRow | null) => void = () => {}
    const pending = new Promise<ShotRow | null>((resolve) => {
      resolvePrefill = resolve
    })
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () =>
        Promise.resolve(
          catalog({
            grinders: [
              { id: GRINDER, name: 'Niche Zero' },
              { id: GRINDER_B, name: 'P64' },
            ],
          }),
        ),
      loadPrefill: () => pending,
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await pickSelect(LABEL_GRINDER, GRINDER_B)
    expect(screen.getByLabelText('Grinder, P64')).toBeTruthy()

    await act(async () => {
      resolvePrefill(seedShot())
      await pending
    })
    await waitFor(() =>
      expect(shownDate(LABEL_ROAST_DATE)).toBe(
        formatCalendarDate('2026-05-01'),
      ),
    )
    expect(screen.getByLabelText('Grinder, P64')).toBeTruthy()
    expect(screen.queryByText('Niche Zero')).toBeNull()
    expect(screen.getByLabelText('Brewing Device, Linea Mini')).toBeTruthy()
  })

  it('clears a prefilled device that is not an espresso option', async () => {
    const otherDevice = '00000000-0000-4000-8000-000000000099'
    const created: Array<ShotCreate> = []
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog()),
      loadPrefill: () =>
        Promise.resolve(
          seedShot({
            brewingDeviceId: otherDevice,
            roastDate: '2026-05-01',
          }),
        ),
      create: (input) => {
        created.push(input)
        return Promise.resolve()
      },
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await waitFor(() =>
      expect(shownDate(LABEL_ROAST_DATE)).toBe(
        formatCalendarDate('2026-05-01'),
      ),
    )
    expect(
      screen.getByLabelText(
        selectTriggerA11yLabel(LABEL_DEVICE, SELECT_DEVICE),
      ),
    ).toBeTruthy()
    expect(screen.queryByLabelText('Brewing Device, Linea Mini')).toBeNull()
    expect(screen.getByLabelText('Grinder, Niche Zero')).toBeTruthy()

    // The placeholder shows for any id it has no option for, so Log is what
    // shows the draft dropped it rather than sending it.
    await enterRecipe()
    await press(LOG)
    expect(created).toEqual([])
    expect(screen.getByText(SELECT_DEVICE_ERROR)).toBeTruthy()
  })

  it('clears a prefilled grinder that is not one of the user’s grinders', async () => {
    const foreignGrinder = '00000000-0000-4000-8000-000000000098'
    const created: Array<ShotCreate> = []
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog()),
      loadPrefill: () =>
        Promise.resolve(
          seedShot({ grinderId: foreignGrinder, roastDate: '2026-05-01' }),
        ),
      create: (input) => {
        created.push(input)
        return Promise.resolve()
      },
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)

    // Logging must ask for a grinder, not send one the API will reject.
    expect(created).toEqual([])
    expect(
      screen.getByLabelText(
        selectTriggerA11yLabel(LABEL_GRINDER, SELECT_GRINDER),
      ),
    ).toBeTruthy()
  })

  it('does not apply prefill after a save has started', async () => {
    let resolvePrefill: (shot: ShotRow | null) => void = () => {}
    const pendingPrefill = new Promise<ShotRow | null>((resolve) => {
      resolvePrefill = resolve
    })
    const created: Array<ShotCreate> = []
    const keys: Array<string> = []
    let failFirst: () => void = () => {}
    const firstCreate = new Promise<void>((_, reject) => {
      failFirst = () => reject(new Error('Network request failed'))
    })
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog({ shots: [] })),
      loadPrefill: () => pendingPrefill,
      create: (input) => {
        created.push(input)
        keys.push(input.idempotencyKey)
        // The first save stays out until the stale prefill has landed.
        return created.length === 1 ? firstCreate : Promise.resolve()
      },
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await enterRecipe()
    await press(LOG)
    expect(created).toHaveLength(1)
    expect(created[0].roastDate).toBeNull()

    await act(async () => {
      resolvePrefill(seedShot())
      await pendingPrefill
    })
    expect(shownDate(LABEL_ROAST_DATE)).not.toBe(
      formatCalendarDate('2026-05-01'),
    )

    await act(async () => {
      failFirst()
      await firstCreate.catch(() => {})
    })
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()
    expect(shownDate(LABEL_ROAST_DATE)).not.toBe(
      formatCalendarDate('2026-05-01'),
    )

    await press(LOG)
    expect(created).toHaveLength(2)
    expect(keys[0]).toBe(keys[1])
    expect(created[1].roastDate).toBeNull()
  })

  it('requests a fresh prefill after a save instead of reusing a pending one', async () => {
    const stale = new Promise<ShotRow | null>(() => {})
    let prefills = 0
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog({ shots: [] })),
      loadPrefill: () => {
        prefills += 1
        return prefills === 1 ? stale : Promise.resolve(seedShot())
      },
      create: () => Promise.resolve(),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await enterRecipe()
    await press(LOG)

    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    expect(prefills).toBe(2)
    expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate('2026-05-01'))
  })

  it('does not show a prefill failure from a lookup begun before the save', async () => {
    let rejectPrefill: (error: Error) => void = () => {}
    const pendingPrefill = new Promise<ShotRow | null>((_resolve, reject) => {
      rejectPrefill = reject
    })
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog({ shots: [] })),
      loadPrefill: () => pendingPrefill,
      create: () => Promise.reject(new Error('Network request failed')),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await enterRecipe()
    await press(LOG)
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()

    await act(async () => {
      rejectPrefill(new Error('Network request failed'))
      await pendingPrefill.catch(() => {})
    })
    expect(screen.queryByText(ERROR_PREFILL_FAILED)).toBeNull()
    expect(screen.queryByTestId(SHOT_FORM_PREFILL_ERROR_TEST_ID)).toBeNull()
  })

  it('requests a fresh prefill after a failed save instead of joining a pending one', async () => {
    const stale = new Promise<ShotRow | null>(() => {})
    let prefills = 0
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog({ shots: [] })),
      loadPrefill: () => {
        prefills += 1
        return prefills === 1 ? stale : Promise.resolve(seedShot())
      },
      // Refused, so nothing to replay: the next lookup reads afresh.
      create: () =>
        Promise.reject(
          Object.assign(new Error('Refused'), {
            data: { code: 'BAD_REQUEST' },
          }),
        ),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await enterRecipe()
    await press(LOG)
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()

    await press(BACK)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    expect(prefills).toBe(2)
    await waitFor(() =>
      expect(shownDate(LABEL_ROAST_DATE)).toBe(
        formatCalendarDate('2026-05-01'),
      ),
    )
  })

  it('shows a retry when the last shot cannot be loaded and still lets you log one', async () => {
    const { api, created } = fakeApi(catalog(), {})
    const espresso: EspressoApi = {
      ...api,
      loadPrefill: () => Promise.reject(new Error('Network request failed')),
    }
    await renderApp(<App auth={signedIn} espresso={espresso} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    expect(
      await screen.findByTestId(SHOT_FORM_PREFILL_ERROR_TEST_ID),
    ).toBeTruthy()
    expect(screen.getByText(ERROR_PREFILL_FAILED)).toBeTruthy()
    expect(screen.getByRole('button', { name: TRY_AGAIN })).toBeTruthy()

    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await enterRecipe()
    await press(LOG)
    expect(created).toHaveLength(1)
    expect(screen.getByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
  })

  it('does not prefill from Try again while a create is pending', async () => {
    let prefillCalls = 0
    let settleCreate: () => void = () => {}
    const pendingCreate = new Promise<void>((resolve) => {
      settleCreate = resolve
    })
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog({ shots: [] })),
      loadPrefill: () => {
        prefillCalls += 1
        return Promise.reject(new Error('Network request failed'))
      },
      create: () => pendingCreate,
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    expect(
      await screen.findByTestId(SHOT_FORM_PREFILL_ERROR_TEST_ID),
    ).toBeTruthy()
    expect(prefillCalls).toBe(1)
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await enterRecipe()
    await press(LOG)
    await press(TRY_AGAIN)
    expect(prefillCalls).toBe(1)
    await act(async () => {
      settleCreate()
      await pendingCreate
    })
  })

  it('drops a prefill that lands after Back instead of keying its draft', async () => {
    const keys = new Map<string, string>()
    let answerA: (shot: ShotRow) => void = () => {}
    const form = (error: string | null) => (
      <ShotForm
        dialedIn={idleDialedInApi}
        userId={ADA_ID}
        catalog={catalog({
          coffees: [
            { id: COFFEE, name: 'Ethiopia Guji' },
            { id: COFFEE_B, name: 'Colombia Huila' },
          ],
        })}
        idempotencyKeys={keys}
        unresolvedSaves={new Map()}
        busy={false}
        error={error}
        onBack={() => {}}
        onClearError={() => {}}
        onSubmit={() => {}}
        loadPrefill={(coffeeId) =>
          coffeeId === COFFEE
            ? new Promise<ShotRow>((resolve) => {
                answerA = resolve
              })
            : Promise.resolve(null)
        }
      />
    )
    const view = await renderWithPicker(form(null), { wrapper: QueryProvider })
    await pickSelect(LABEL_COFFEE, COFFEE)
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await enterRecipe()
    // A save whose response was lost keys this draft.
    await press(LOG)
    await view.rerender(form(ERROR_SAVE_FAILED))
    expect(keys.size).toBe(1)

    // Coffee A again: its lookup is out when the user goes Back.
    await pickSelect(LABEL_COFFEE, COFFEE_B)
    await pickSelect(LABEL_COFFEE, COFFEE)
    await view.unmount()
    await act(() => answerA(seedShot()))

    expect(keys.size).toBe(1)
  })

  it('prefills the coffee chosen during a pending save once the save fails', async () => {
    const loadIds: Array<string> = []
    const form = (error: string | null) => (
      <ShotForm
        dialedIn={idleDialedInApi}
        userId={ADA_ID}
        catalog={catalog({
          coffees: [
            { id: COFFEE, name: 'Ethiopia Guji' },
            { id: COFFEE_B, name: 'Colombia Huila' },
          ],
          grinders: [
            { id: GRINDER, name: 'Niche Zero' },
            { id: GRINDER_B, name: 'P64' },
          ],
        })}
        idempotencyKeys={new Map()}
        unresolvedSaves={new Map()}
        busy={false}
        error={error}
        onBack={() => {}}
        onClearError={() => {}}
        onSubmit={() => {}}
        loadPrefill={(coffeeId) => {
          loadIds.push(coffeeId)
          if (coffeeId === COFFEE_B) {
            return Promise.resolve(
              seedShot({
                coffeeId: COFFEE_B,
                coffeeName: 'Colombia Huila',
                roastDate: '2026-04-01',
                grinderId: GRINDER_B,
              }),
            )
          }
          return Promise.resolve(seedShot())
        }}
      />
    )
    const view = await renderWithPicker(form(null), { wrapper: QueryProvider })
    await pickSelect(LABEL_COFFEE, COFFEE)
    await waitFor(() =>
      expect(shownDate(LABEL_ROAST_DATE)).toBe(
        formatCalendarDate('2026-05-01'),
      ),
    )
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await enterRecipe()
    await press(LOG)
    const loadsDuringSave = loadIds.length

    await pickSelect(LABEL_COFFEE, COFFEE_B)
    expect(loadIds).toHaveLength(loadsDuringSave)
    expect(shownDate(LABEL_ROAST_DATE)).not.toBe(
      formatCalendarDate('2026-05-01'),
    )
    expect(shownDate(LABEL_ROAST_DATE)).not.toBe(
      formatCalendarDate('2026-04-01'),
    )

    await view.rerender(form(ERROR_SAVE_FAILED))
    await waitFor(() =>
      expect(shownDate(LABEL_ROAST_DATE)).toBe(
        formatCalendarDate('2026-04-01'),
      ),
    )
    expect(shownDate(LABEL_ROAST_DATE)).not.toBe(
      formatCalendarDate('2026-05-01'),
    )
    expect(loadIds.at(-1)).toBe(COFFEE_B)
  })

  it('fills the lost save from Try again so Log replays it', async () => {
    let prefillCalls = 0
    const created: Array<ShotCreate> = []
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog({ shots: [] })),
      loadPrefill: () => {
        prefillCalls += 1
        if (prefillCalls === 1) {
          return Promise.reject(new Error('Network request failed'))
        }
        return Promise.resolve(seedShot())
      },
      create: (input) =>
        Promise.resolve().then(() => {
          created.push(input)
          throw new Error('Network request failed')
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    expect(
      await screen.findByTestId(SHOT_FORM_PREFILL_ERROR_TEST_ID),
    ).toBeTruthy()
    expect(prefillCalls).toBe(1)
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await enterRecipe()
    await press(LOG)
    expect(created).toHaveLength(1)
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()

    // A changed roast date under that key would be refused as a conflict.
    await press(TRY_AGAIN)
    await act(async () => {})
    expect(shownDate(LABEL_ROAST_DATE)).not.toBe(
      formatCalendarDate('2026-05-01'),
    )

    await press(LOG)
    expect(created).toHaveLength(2)
    expect(created[1]).toEqual(created[0])
  })

  it('prefills a newly chosen coffee after a failed save', async () => {
    const created: Array<ShotCreate> = []
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () =>
        Promise.resolve(
          catalog({
            coffees: [
              { id: COFFEE, name: 'Ethiopia Guji' },
              { id: COFFEE_B, name: 'Colombia Huila' },
            ],
            grinders: [
              { id: GRINDER, name: 'Niche Zero' },
              { id: GRINDER_B, name: 'P64' },
            ],
          }),
        ),
      loadPrefill: (coffeeId) => {
        if (coffeeId === COFFEE_B) {
          return Promise.resolve(
            seedShot({
              coffeeId: COFFEE_B,
              coffeeName: 'Colombia Huila',
              roastDate: '2026-04-01',
              grinderId: GRINDER_B,
            }),
          )
        }
        return Promise.resolve(seedShot())
      },
      create: (input) =>
        Promise.resolve().then(() => {
          created.push(input)
          throw new Error('Network request failed')
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(created).toHaveLength(1)
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()

    await pickSelect(LABEL_COFFEE, COFFEE_B)
    await waitFor(() =>
      expect(shownDate(LABEL_ROAST_DATE)).toBe(
        formatCalendarDate('2026-04-01'),
      ),
    )
  })

  it('does not apply a pre-save prefill after a later coffee is chosen', async () => {
    let resolvePrefill: (shot: ShotRow | null) => void = () => {}
    const pendingPrefill = new Promise<ShotRow | null>((resolve) => {
      resolvePrefill = resolve
    })
    const created: Array<ShotCreate> = []
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () =>
        Promise.resolve(
          catalog({
            coffees: [
              { id: COFFEE, name: 'Ethiopia Guji' },
              { id: COFFEE_B, name: 'Colombia Huila' },
            ],
            grinders: [
              { id: GRINDER, name: 'Niche Zero' },
              { id: GRINDER_B, name: 'P64' },
            ],
          }),
        ),
      loadPrefill: (coffeeId) => {
        if (coffeeId === COFFEE_B) {
          return Promise.resolve(
            seedShot({
              coffeeId: COFFEE_B,
              coffeeName: 'Colombia Huila',
              roastDate: '2026-04-01',
              grinderId: GRINDER_B,
            }),
          )
        }
        return pendingPrefill
      },
      create: (input) =>
        Promise.resolve().then(() => {
          created.push(input)
          throw new Error('Network request failed')
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickSelect(LABEL_COFFEE, COFFEE)
    await pickSelect(LABEL_GRINDER, GRINDER)
    await pickSelect(LABEL_DEVICE, ESP_DEVICE)
    await enterRecipe()
    await press(LOG)
    expect(created).toHaveLength(1)
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()

    await pickSelect(LABEL_COFFEE, COFFEE_B)
    await waitFor(() =>
      expect(shownDate(LABEL_ROAST_DATE)).toBe(
        formatCalendarDate('2026-04-01'),
      ),
    )

    await act(async () => {
      resolvePrefill(seedShot())
      await pendingPrefill
    })
    expect(shownDate(LABEL_ROAST_DATE)).not.toBe(
      formatCalendarDate('2026-05-01'),
    )
    expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate('2026-04-01'))
  })

  it('does not report the stored shot after a failed save is edited and retried', async () => {
    const stored: Array<ShotRow> = []
    const keys: Array<string> = []
    let creates = 0
    const api: EspressoApi = {
      ...pagingFor(() => stored),
      load: () => Promise.resolve(catalog({ shots: [...stored] })),
      loadPrefill: () => Promise.resolve(seedShot()),
      create: (input) =>
        Promise.resolve().then(() => {
          keys.push(input.idempotencyKey)
          creates += 1
          if (creates === 1) {
            stored.push(
              seedShot({
                id: 'shot-old',
                dose: '18',
                grindSetting: GRIND_MARKER,
              }),
            )
            throw new Error('Network request failed')
          }
          if (input.idempotencyKey === keys[0] && input.dose !== '18') {
            throw Object.assign(
              new Error('This shot was already saved with different settings.'),
              { data: { code: TRPC_CONFLICT } },
            )
          }
          stored.push(
            seedShot({
              id: 'shot-new',
              dose: input.dose,
              grindSetting: GRIND_MARKER,
            }),
          )
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(screen.getByText(ERROR_SAVE_FAILED)).toBeTruthy()

    await fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), '22')
    await press(LOG)

    expect(keys[0]).toMatch(IDEMPOTENCY_KEY_PATTERN)
    expect(keys[1]).toMatch(IDEMPOTENCY_KEY_PATTERN)
    expect(keys[0]).not.toBe(keys[1])
    expect(
      await screen.findByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-new`),
    ).toBeTruthy()
    expect(screen.getByText(/Dose 22g/)).toBeTruthy()
    expect(screen.getByText(/Dose 18g/)).toBeTruthy()
    expect(
      screen.queryByText(
        'This shot was already saved with different settings.',
      ),
    ).toBeNull()
  })

  it('reuses the first key when a failed save is edited and then edited back', async () => {
    const keys: Array<string> = []
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog({ shots: [] })),
      loadPrefill: () => Promise.resolve(seedShot()),
      create: (input) =>
        Promise.resolve().then(() => {
          keys.push(input.idempotencyKey)
          throw new Error('Network request failed')
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    await fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), '22')
    await press(LOG)
    await fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), '18')
    await press(LOG)

    expect(keys).toHaveLength(3)
    expect(keys[1]).not.toBe(keys[0])
    expect(keys[2]).toBe(keys[0])
  })

  it('reuses the key when a failed save only rewrites a weight as equal decimal text', async () => {
    const keys: Array<string> = []
    const api: EspressoApi = {
      ...pagingFor(() => []),
      load: () => Promise.resolve(catalog({ shots: [] })),
      loadPrefill: () => Promise.resolve(seedShot()),
      create: (input) =>
        Promise.resolve().then(() => {
          keys.push(input.idempotencyKey)
          throw new Error('Network request failed')
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    await fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), '18.0')
    await press(LOG)
    await fireEvent.changeText(screen.getByLabelText(LABEL_DOSE), '19')
    await press(LOG)

    expect(keys).toHaveLength(3)
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[0])
  })

  it('keeps a newer first page when an older refresh arrives late', async () => {
    const pages: Array<
      (page: {
        items: Array<ShotRow>
        total: number
        nextCursor: EspressoShotCursor | null
      }) => void
    > = []
    let shots = [seedShot({ id: 'shot-old', coffeeName: 'Old Guji' })]
    const initial = catalog({ shots })
    let firstPages = 0
    const api: EspressoApi = {
      load: () =>
        Promise.resolve({ ...initial, shots: [...shots], total: shots.length }),
      listShots: () => {
        firstPages += 1
        if (firstPages === 1) {
          return Promise.resolve({
            items: [...shots],
            total: shots.length,
            nextCursor: null,
          })
        }
        return new Promise((resolve) => {
          pages.push(resolve)
        })
      },
      loadPrefill: () => Promise.resolve(seedShot()),
      create: (input) =>
        Promise.resolve().then(() => {
          shots = [
            seedShot({
              id: `shot-${input.grindSetting}`,
              coffeeName: `Logged ${input.grindSetting}`,
              grindSetting: input.grindSetting,
              dose: input.dose,
              yield: input.yield,
              time: input.time,
            }),
            ...shots,
          ]
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe('first-save')
    await press(LOG)
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()

    await openForm()
    await pickCoffee()
    await enterRecipe('second-save')
    await press(LOG)
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(pages).toHaveLength(2)

    await act(async () => {
      pages[1]({
        items: [
          seedShot({
            id: 'shot-second-save',
            coffeeName: 'Logged second-save',
          }),
          seedShot({ id: 'shot-first-save', coffeeName: 'Logged first-save' }),
        ],
        total: 2,
        nextCursor: null,
      })
      await Promise.resolve()
    })
    expect(await screen.findByText('Logged second-save')).toBeTruthy()

    await act(async () => {
      pages[0]({
        items: [
          seedShot({ id: 'shot-first-save', coffeeName: 'Logged first-save' }),
        ],
        total: 1,
        nextCursor: null,
      })
      await Promise.resolve()
    })
    expect(screen.getByText('Logged second-save')).toBeTruthy()
  })

  it('does not load the next page while a refresh is in flight', async () => {
    const all = Array.from({ length: 25 }, (_, index) =>
      seedShot({
        id: `shot-${index}`,
        coffeeName: `Coffee ${index}`,
      }),
    )
    const cursors: Array<EspressoShotCursor | null | undefined> = []
    let resolveRefresh:
      | ((page: {
          items: Array<ShotRow>
          total: number
          nextCursor: EspressoShotCursor | null
        }) => void)
      | null = null
    let firstPages = 0
    const api: EspressoApi = {
      load: () => Promise.resolve(catalog({ shots: all.slice(0, 20) })),
      listShots: (cursor) => {
        cursors.push(cursor)
        if (!cursor) {
          firstPages += 1
          if (firstPages === 1) {
            return Promise.resolve(pageFrom(all, cursor))
          }
          return new Promise((resolve) => {
            resolveRefresh = resolve
          })
        }
        return Promise.resolve(pageFrom(all, cursor))
      },
      loadPrefill: () => Promise.resolve(seedShot()),
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(screen.getByText('Coffee 0')).toBeTruthy()

    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(cursors).toEqual([undefined, undefined])

    await fireEvent(screen.getByTestId(SHOT_LIST_TEST_ID), 'onEndReached')
    expect(cursors).toEqual([undefined, undefined])
    expect(screen.queryByText('Coffee 20')).toBeNull()

    await act(async () => {
      resolveRefresh?.({
        items: all.slice(0, 20),
        total: all.length,
        nextCursor: pageCursor(all[19].id),
      })
      await Promise.resolve()
    })
    await fireEvent(screen.getByTestId(SHOT_LIST_TEST_ID), 'onEndReached')
    await waitFor(() => expect(cursors).toContain(pageCursor('shot-19')))
    expect(cursors).not.toContain('shot-19')
  })

  it('keeps the loaded list when a save refresh fails', async () => {
    const all = Array.from({ length: 25 }, (_, index) =>
      seedShot({
        id: `shot-${index}`,
        coffeeName: `Coffee ${index}`,
      }),
    )
    const cursors: Array<EspressoShotCursor | null | undefined> = []
    let firstPages = 0
    const api: EspressoApi = {
      load: () => Promise.resolve(catalog({ shots: all.slice(0, 20) })),
      listShots: (cursor) => {
        cursors.push(cursor)
        if (!cursor) {
          firstPages += 1
          if (firstPages === 1) return Promise.resolve(pageFrom(all, cursor))
          return Promise.reject(new Error('Network request failed'))
        }
        return Promise.resolve(pageFrom(all, cursor))
      },
      loadPrefill: () => Promise.resolve(seedShot()),
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(screen.getByText('Coffee 0')).toBeTruthy()
    expect(screen.getByText(LOAD_MORE_SHOTS)).toBeTruthy()

    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    await waitFor(() =>
      expect(screen.getByText(ERROR_LOAD_FAILED)).toBeTruthy(),
    )
    expect(cursors).toEqual([undefined, undefined])

    expect(screen.getByText('Coffee 0')).toBeTruthy()
    expect(screen.getByText(ERROR_LOAD_FAILED)).toBeTruthy()
    expect(screen.queryByText('Coffee 20')).toBeNull()

    // Paging on from the pre-save page would hide the failed refresh and
    // extend a list that no longer matches the server.
    await fireEvent(screen.getByTestId(SHOT_LIST_TEST_ID), 'onEndReached')
    await act(async () => {
      await Promise.resolve()
    })
    expect(cursors).toEqual([undefined, undefined])
    expect(screen.queryByText('Coffee 20')).toBeNull()
    expect(screen.getByText(ERROR_LOAD_FAILED)).toBeTruthy()
    // Nor does the footer offer a Load more that would do nothing.
    expect(screen.queryByText(LOAD_MORE_SHOTS)).toBeNull()
  })

  it('shows retry progress and ignores repeat taps after a failed refresh', async () => {
    const all = Array.from({ length: 5 }, (_, index) =>
      seedShot({ id: `shot-${index}`, coffeeName: `Coffee ${index}` }),
    )
    let firstPages = 0
    let finishRetry: (page: ReturnType<typeof pageFrom>) => void = () => {}
    const api: EspressoApi = {
      load: () => Promise.resolve(catalog({ shots: all })),
      listShots: (cursor) => {
        firstPages += 1
        if (firstPages === 1) return Promise.resolve(pageFrom(all, cursor))
        if (firstPages === 2) {
          return Promise.reject(new Error('Network request failed'))
        }
        return new Promise((resolve) => {
          finishRetry = resolve
        })
      },
      loadPrefill: () => Promise.resolve(seedShot()),
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    await waitFor(() =>
      expect(screen.getByText(ERROR_LOAD_FAILED)).toBeTruthy(),
    )

    await press(TRY_AGAIN)
    const retrying = await screen.findByRole('button', { name: TRYING_AGAIN })
    expect(retrying.props.accessibilityState).toMatchObject({
      busy: true,
      disabled: true,
    })
    expect(screen.getByText(ERROR_LOAD_FAILED)).toBeTruthy()
    await fireEvent.press(retrying)
    expect(firstPages).toBe(3)

    await act(() => finishRetry(pageFrom(all)))
    await waitFor(() =>
      expect(screen.queryByText(ERROR_LOAD_FAILED)).toBeNull(),
    )
  })

  it('retries a failed history read while equipment is still loading', async () => {
    const all = Array.from({ length: 3 }, (_, index) =>
      seedShot({ id: `shot-${index}`, coffeeName: `Coffee ${index}` }),
    )
    let loads = 0
    let historyReads = 0
    const api: EspressoApi = {
      load: () => {
        loads += 1
        return new Promise(() => {})
      },
      listShots: (cursor) => {
        historyReads += 1
        return historyReads === 1
          ? Promise.reject(new Error('Network request failed'))
          : Promise.resolve(pageFrom(all, cursor))
      },
      loadPrefill: () => Promise.resolve(seedShot()),
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    await waitFor(() =>
      expect(screen.getByText(ERROR_LOAD_FAILED)).toBeTruthy(),
    )

    const retry = screen.getByRole('button', { name: TRY_AGAIN })
    expect(retry.props.accessibilityState).toMatchObject({ disabled: false })
    await fireEvent.press(retry)
    await waitFor(() =>
      expect(screen.queryByText(ERROR_LOAD_FAILED)).toBeNull(),
    )
    expect(await screen.findByText('Coffee 0')).toBeTruthy()
    expect(historyReads).toBe(2)
    // The pending equipment request is left to finish, not started again.
    expect(loads).toBe(1)
  })

  it('drops an in-flight next page after a refresh', async () => {
    const all = Array.from({ length: 25 }, (_, index) =>
      seedShot({
        id: `shot-${index}`,
        coffeeName: `Coffee ${index}`,
      }),
    )
    let shots = all.slice(0, 20)
    let total = 25
    let resolveMore:
      | ((page: {
          items: Array<ShotRow>
          total: number
          nextCursor: EspressoShotCursor | null
        }) => void)
      | null = null
    const cursors: Array<EspressoShotCursor> = []
    const api: EspressoApi = {
      load: () => Promise.resolve(catalog({ shots })),
      listShots: (cursor) => {
        if (!cursor) {
          return Promise.resolve({
            items: shots,
            total,
            nextCursor:
              shots.length < total
                ? pageCursor(shots[shots.length - 1].id)
                : null,
          })
        }
        cursors.push(cursor)
        return new Promise((resolve) => {
          resolveMore = resolve
        })
      },
      loadPrefill: () => Promise.resolve(seedShot()),
      create: () =>
        Promise.resolve().then(() => {
          shots = [
            seedShot({ id: 'shot-new', coffeeName: 'Logged new' }),
            ...all.slice(0, 19),
          ]
          total = 26
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(screen.getByText('Coffee 0')).toBeTruthy()
    await fireEvent(screen.getByTestId(SHOT_LIST_TEST_ID), 'onEndReached')
    expect(resolveMore).toBeTruthy()

    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(await screen.findByText('Logged new')).toBeTruthy()

    await act(async () => {
      resolveMore?.({
        items: [seedShot({ id: 'shot-20', coffeeName: 'Coffee 20' })],
        total: 25,
        nextCursor: null,
      })
      await Promise.resolve()
    })
    // Render every row, so a stale row past the first page would show.
    await showAllRows()
    expect(screen.queryByText('Coffee 20')).toBeNull()
    expect(screen.getByText('Logged new')).toBeTruthy()

    // The stale reply's null cursor must not replace the refreshed one.
    await fireEvent(screen.getByTestId(SHOT_LIST_TEST_ID), 'onEndReached')
    await waitFor(() => expect(cursors).toHaveLength(2))
    expect(cursors[1]).toBe(pageCursor('shot-18'))
  })

  it('clears the load-more spinner when a refresh fails', async () => {
    const all = Array.from({ length: 25 }, (_, index) =>
      seedShot({
        id: `shot-${index}`,
        coffeeName: `Coffee ${index}`,
      }),
    )
    let shots = all.slice(0, 20)
    let total = 25
    let resolveMore:
      | ((page: {
          items: Array<ShotRow>
          total: number
          nextCursor: EspressoShotCursor | null
        }) => void)
      | null = null
    let firstPages = 0
    const api: EspressoApi = {
      load: () => Promise.resolve(catalog({ shots })),
      listShots: (cursor) => {
        if (!cursor) {
          firstPages += 1
          if (firstPages === 1) {
            return Promise.resolve({
              items: shots,
              total,
              nextCursor:
                shots.length < total
                  ? pageCursor(shots[shots.length - 1].id)
                  : null,
            })
          }
          return Promise.reject(new Error('Network request failed'))
        }
        return new Promise((resolve) => {
          resolveMore = resolve
        })
      },
      loadPrefill: () => Promise.resolve(seedShot()),
      create: () =>
        Promise.resolve().then(() => {
          shots = [
            seedShot({ id: 'shot-new', coffeeName: 'Logged new' }),
            ...all.slice(0, 19),
          ]
          total = 26
        }),
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(screen.getByText('Coffee 0')).toBeTruthy()
    await fireEvent(screen.getByTestId(SHOT_LIST_TEST_ID), 'onEndReached')
    expect(resolveMore).toBeTruthy()
    expect(screen.getByLabelText(LOADING_MORE_SHOTS)).toBeTruthy()

    await openForm()
    await pickCoffee()
    await enterRecipe()
    await press(LOG)
    expect(await screen.findByText(ERROR_LOAD_FAILED)).toBeTruthy()
    expect(screen.queryByLabelText(LOADING_MORE_SHOTS)).toBeNull()
    expect(screen.getByText('Coffee 0')).toBeTruthy()
  })

  it('retries the next page from the list footer when loading more fails', async () => {
    const all = Array.from({ length: 25 }, (_, index) =>
      seedShot({
        id: `shot-${index}`,
        coffeeName: `Coffee ${index}`,
      }),
    )
    const cursors: Array<EspressoShotCursor | null | undefined> = []
    let attempts = 0
    const api: EspressoApi = {
      ...pagingFor(() => all),
      load: () => Promise.resolve(catalog({ shots: all.slice(0, 20) })),
      listShots: (cursor) => {
        cursors.push(cursor)
        if (!cursor) return Promise.resolve(pageFrom(all, cursor))
        attempts += 1
        if (attempts === 1) {
          return Promise.reject(new Error('Network request failed'))
        }
        return Promise.resolve(pageFrom(all, cursor))
      },
      create: async () => {},
    }
    const view = await renderApp(<App auth={signedIn} espresso={api} />)
    expect(screen.getByText('Coffee 0')).toBeTruthy()
    expect(screen.queryByText('Coffee 20')).toBeNull()

    await fireEvent(screen.getByTestId(SHOT_LIST_TEST_ID), 'onEndReached')
    expect(await screen.findByText(ERROR_LOAD_MORE_FAILED)).toBeTruthy()
    const loadMoreDest = process.env.VERIFY_MOBILE_LOAD_MORE_ARTIFACTS
    if (loadMoreDest) writeHostTreeArtifacts(view, loadMoreDest)
    expect(screen.queryByLabelText(LOADING_MORE_SHOTS)).toBeNull()
    expect(screen.queryByText('Coffee 20')).toBeNull()

    await fireEvent(screen.getByTestId(SHOT_LIST_TEST_ID), 'onEndReached')
    expect(cursors).toEqual([undefined, pageCursor('shot-19')])
    expect(screen.getByText(ERROR_LOAD_MORE_FAILED)).toBeTruthy()

    await press(TRY_AGAIN)
    await waitFor(() =>
      expect(cursors).toEqual([
        undefined,
        pageCursor('shot-19'),
        pageCursor('shot-19'),
      ]),
    )
    expect(screen.queryByText(ERROR_LOAD_MORE_FAILED)).toBeNull()
    expect(screen.queryByLabelText(LOADING_MORE_SHOTS)).toBeNull()
    await showAllRows()
    await waitFor(() =>
      expect(
        screen.getByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-20`),
      ).toBeTruthy(),
    )
    for (const index of [20, 21, 22, 23, 24]) {
      expect(
        screen.getByTestId(`${SHOT_ROW_TEST_ID_PREFIX}shot-${index}`),
      ).toBeTruthy()
      expect(screen.getByText(`Coffee ${index}`)).toBeTruthy()
    }
  })

  it('does not request the same next page twice before a render', async () => {
    const all = Array.from({ length: 25 }, (_, index) =>
      seedShot({
        id: `shot-${index}`,
        coffeeName: `Coffee ${index}`,
      }),
    )
    let attempts = 0
    const cursors: Array<EspressoShotCursor> = []
    let resolveFirst:
      | ((page: {
          items: Array<ShotRow>
          total: number
          nextCursor: EspressoShotCursor | null
        }) => void)
      | null = null
    const api: EspressoApi = {
      load: () => Promise.resolve(catalog({ shots: all.slice(0, 20) })),
      listShots: (cursor) => {
        if (!cursor) {
          return Promise.resolve({
            items: all.slice(0, 20),
            total: all.length,
            nextCursor: pageCursor(all[19].id),
          })
        }
        attempts += 1
        cursors.push(cursor)
        if (attempts === 1) {
          return new Promise((resolve) => {
            resolveFirst = resolve
          })
        }
        return Promise.resolve({
          items: [all[21]],
          total: all.length,
          nextCursor: null,
        })
      },
      loadPrefill: () => Promise.resolve(seedShot()),
      create: async () => {},
    }
    await renderApp(<App auth={signedIn} espresso={api} />)
    expect(screen.getByText('Coffee 0')).toBeTruthy()

    const { onEndReached } = screen.getByTestId(SHOT_LIST_TEST_ID).props
    await act(() => {
      onEndReached()
      onEndReached()
    })
    expect(attempts).toBe(1)
    expect(resolveFirst).toBeTruthy()
    expect(screen.queryByText(ERROR_LOAD_MORE_FAILED)).toBeNull()

    await act(async () => {
      resolveFirst?.({
        items: [all[20]],
        total: all.length,
        nextCursor: pageCursor(all[20].id),
      })
      await Promise.resolve()
    })
    expect(screen.queryByText(ERROR_LOAD_MORE_FAILED)).toBeNull()
    expect(attempts).toBe(1)

    await fireEvent(screen.getByTestId(SHOT_LIST_TEST_ID), 'onEndReached')
    await waitFor(() => expect(attempts).toBe(2))
    expect(screen.queryByText(ERROR_LOAD_MORE_FAILED)).toBeNull()
    // Each page is asked for once, after the page before it.
    expect(cursors).toEqual([pageCursor('shot-19'), pageCursor('shot-20')])
  })

  it('names same-name coffees with their roaster in the list', async () => {
    const { api } = fakeApi(
      catalog({
        shots: [
          seedShot({ id: 'shot-sey', roasterName: 'Sey' }),
          seedShot({ id: 'shot-onyx', roasterName: 'Onyx' }),
        ],
      }),
    )
    await renderApp(<App auth={signedIn} espresso={api} />)
    for (const [id, roaster] of [
      ['shot-sey', 'Sey'],
      ['shot-onyx', 'Onyx'],
    ]) {
      const row = within(screen.getByTestId(`${SHOT_ROW_TEST_ID_PREFIX}${id}`))
      expect(row.getByText('Ethiopia Guji')).toBeTruthy()
      expect(row.getByText(roaster)).toBeTruthy()
      expect(
        row.getByRole('button', {
          name: markLabel(`Ethiopia Guji · ${roaster}`),
        }),
      ).toBeTruthy()
    }
  })
})
