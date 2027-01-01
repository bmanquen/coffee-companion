import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Dimensions, Platform, StyleSheet, TextInput } from 'react-native'
import { router } from 'expo-router'
import { calendarDateFromLocalDate } from '@coffee-companion/api/lib/calendar-date'
import {
  NAME_MAX_LENGTH,
  NOTES_MAX_LENGTH,
  ROAST_DATE_AFTER_BREW,
} from '@coffee-companion/api/lib/text-limits'
import { SignedInHome, backSwipeEnabled, renderApp } from '../test/render-app'
import { SIGN_OUT_TEST_ID } from '../welcome'
import { pickDate, shownDate } from '../test/pick-date'
import {
  datePickerTestId,
  dateTriggerTestId,
  formatCalendarDate,
} from '../ui/date-field'
import { renderWithPicker } from '../test/render-picker'
import { COFFEE_FORM_TEST_ID } from '../coffees/copy'
import { markLabel } from '../dialed-in/copy'
import {
  BACK,
  ENTER_A_GRIND_SETTING,
  ENTER_A_NUMBER,
  LABEL_COFFEE,
  LABEL_DEVICE,
  LABEL_DOSE,
  LABEL_GRIND,
  LABEL_GRINDER,
  LABEL_NOTES,
  LABEL_ROAST_DATE,
  LOAD_MORE_SHOTS,
  LOG_SHOT_TEST_ID,
  MUST_BE_A_WHOLE_NUMBER,
  SELECT_COFFEE_ERROR,
  SELECT_DEVICE_ERROR,
  SELECT_GRINDER_ERROR,
  SELECT_ROAST_DATE,
  TRY_AGAIN,
} from '../espresso/copy'
import {
  fieldTestId,
  selectAddTestId,
  selectOptionTestId,
  selectSearchTestId,
  selectTriggerTestId,
  selectValueTestId,
} from '../ui/fields'
import { NO_BREW_FILTERS } from '../brew-filters/types'
import { idleDialedInApi } from '../dialed-in/types'
import {
  LABEL_BREW_METHOD,
  LABEL_METHOD,
  LABEL_WATER,
  LABEL_WATER_TEMP,
  POUR_OVER,
  SAVE_MAY_HAVE_GONE_THROUGH,
  SELECT_METHOD_ERROR,
} from './copy'
import { MethodBrewForm } from './MethodBrewForm'
import { MethodBrewList } from './MethodBrewList'
import type {
  MethodBrewApi as PourOverApi,
  MethodBrewCatalog as PourOverCatalog,
  MethodBrewRow as PourOverRow,
} from './types'

const {
  errorLoad: ERROR_LOAD_POUR_OVER,
  labelTimeMajor: LABEL_BREW_MINUTES,
  labelTimeMinor: LABEL_BREW_SECONDS,
  logBrewTestId: LOG_BREW_TEST_ID,
  formErrorTestId: POUR_OVER_FORM_ERROR_TEST_ID,
  formTestId: POUR_OVER_FORM_TEST_ID,
  logTestId: POUR_OVER_LOG_TEST_ID,
  rowTestIdPrefix: POUR_OVER_ROW_TEST_ID_PREFIX,
  refreshing: REFRESHING_POUR_OVER,
} = POUR_OVER

const CATALOG: PourOverCatalog = {
  coffees: [
    { id: 'coffee-guji', name: 'Guji', label: 'Guji · Sey' },
    { id: 'coffee-nyeri', name: 'Nyeri', label: 'Nyeri · Onyx' },
  ],
  methods: [
    { id: 'method-standard', name: 'Standard' },
    { id: 'method-hoffmann', name: 'Hoffmann' },
  ],
  grinders: [
    { id: 'grinder-comandante', name: 'Comandante' },
    { id: 'grinder-ode', name: 'Ode' },
  ],
  devices: [
    { id: 'device-v60', name: 'V60' },
    { id: 'device-kalita', name: 'Kalita' },
  ],
}

const BREW: PourOverRow = {
  id: 'brew-1',
  coffeeName: 'Guji',
  roasterName: 'Sey',
  methodName: 'Hoffmann',
  grindSetting: '24',
  dose: '15',
  water: '250',
  time: 165,
  sealed: false,
  isDialedIn: false,
  brewingDeviceId: 'device-v60',
}

function fakeApi(overrides: Partial<PourOverApi> = {}) {
  const api: PourOverApi = {
    list: jest.fn(() => Promise.resolve({ items: [BREW], total: 1 })),
    catalog: jest.fn(() => Promise.resolve(CATALOG)),
    latest: jest.fn(() => Promise.resolve(null)),
    addMethod: jest.fn((name: string) =>
      Promise.resolve({ id: `method-${name}`, name }),
    ),
    create: jest.fn(() => Promise.resolve()),
    ...overrides,
  }
  return api
}

async function openPourOver(api: PourOverApi) {
  await renderApp(
    <SignedInHome
      name="Ada Lovelace"
      userId="user-ada"
      onSignOut={() => {}}
      pourOver={api}
    />,
  )
  await screen.findByTestId(LOG_SHOT_TEST_ID)
  await pick(LABEL_BREW_METHOD, 'pourover')
  await screen.findByTestId(`${POUR_OVER_ROW_TEST_ID_PREFIX}${BREW.id}`)
}

async function openForm(api: PourOverApi) {
  await openPourOver(api)
  await fireEvent.press(screen.getByTestId(LOG_BREW_TEST_ID))
  await screen.findByTestId(POUR_OVER_FORM_TEST_ID)
  await waitFor(() =>
    expect(
      screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)).props
        .accessibilityState?.disabled,
    ).toBeFalsy(),
  )
}

async function pick(label: string, optionId: string) {
  await fireEvent.press(screen.getByTestId(selectTriggerTestId(label)))
  await fireEvent.press(await screen.findByTestId(selectOptionTestId(optionId)))
}

const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(fieldTestId(label)), text)

const shown = (label: string) =>
  screen.getByTestId(selectValueTestId(label)).props.children

async function fillRecipe() {
  await type(LABEL_DOSE, '15,5')
  await type(LABEL_WATER, '250')
  await type(LABEL_BREW_MINUTES, '2')
  await type(LABEL_BREW_SECONDS, '45')
  await type(LABEL_WATER_TEMP, '94')
  await type(LABEL_GRIND, '24 clicks')
}

describe('Pour Over on the Brews tab', () => {
  it('switches the Brews tab from Espresso to the Pour Over log', async () => {
    const api = fakeApi()
    await openPourOver(api)

    expect(screen.queryByTestId(LOG_SHOT_TEST_ID)).toBeNull()
    expect(
      screen.getByText(
        'Hoffmann · Grind 24 · Dose 15g · Water 250g · Ratio 1:16.67 · Time 2m 45s',
      ),
    ).toBeTruthy()
    expect(screen.getByText('Guji').props.numberOfLines).toBe(2)
    expect(screen.getByText('Sey').props.numberOfLines).toBe(1)
    expect(
      screen.getByRole('button', { name: markLabel('Guji · Sey') }),
    ).toBeTruthy()
    expect(api.list).toHaveBeenCalledWith(0, expect.anything(), NO_BREW_FILTERS)
  })

  it('keeps the two Brew Time inputs level at every text size, with their error under both and read on each', async () => {
    const window = Dimensions.get('window')
    const timeRow = () => {
      let node = screen.getByTestId(fieldTestId(LABEL_BREW_MINUTES)).parent
      while (node && !StyleSheet.flatten(node.props.style)?.flexDirection) {
        node = node.parent
      }
      if (!node) throw new Error('no Brew Time row')
      return node
    }
    const layout = () => {
      const style = StyleSheet.flatten(timeRow().props.style)
      return [style.flexDirection, style.alignItems]
    }
    try {
      await act(() =>
        Dimensions.set({ window: { ...window, width: 320, fontScale: 1.3 } }),
      )
      await openForm(fakeApi())
      expect(layout()).toEqual(['row', 'flex-end'])
      await type(LABEL_BREW_MINUTES, '2.5')
      await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
      expect(screen.getByText(MUST_BE_A_WHOLE_NUMBER)).toBeTruthy()
      expect(within(timeRow()).queryByText(MUST_BE_A_WHOLE_NUMBER)).toBeNull()
      for (const label of [LABEL_BREW_MINUTES, LABEL_BREW_SECONDS]) {
        expect(
          screen.getByTestId(fieldTestId(label)).props.accessibilityHint,
        ).toBe(MUST_BE_A_WHOLE_NUMBER)
      }
      await screen.unmount()

      await act(() => Dimensions.set({ window: { ...window, fontScale: 2 } }))
      await openForm(fakeApi())
      expect(layout()).toEqual(['row', 'flex-end'])
    } finally {
      await act(() => Dimensions.set({ window }))
    }
  })

  it('says what is missing and saves nothing', async () => {
    const api = fakeApi()
    await openForm(api)

    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))

    for (const message of [
      SELECT_COFFEE_ERROR,
      SELECT_METHOD_ERROR,
      SELECT_GRINDER_ERROR,
      SELECT_DEVICE_ERROR,
      ENTER_A_GRIND_SETTING,
    ]) {
      expect(screen.getByText(message)).toBeTruthy()
    }
    // Dose, water, brew time and water temp.
    expect(screen.getAllByText(ENTER_A_NUMBER)).toHaveLength(4)
    expect(api.create).not.toHaveBeenCalled()
  })

  it("carries the Coffee's last setup forward and logs the brew", async () => {
    const api = fakeApi({
      latest: jest.fn(() =>
        Promise.resolve({
          methodId: 'method-hoffmann',
          grinderId: 'grinder-ode',
          brewingDeviceId: 'device-kalita',
          roastDate: '2026-11-20',
        }),
      ),
    })
    await openForm(api)
    // A grinder chosen before the Coffee stays as chosen.
    await pick(LABEL_GRINDER, 'grinder-comandante')

    await pick(LABEL_COFFEE, 'coffee-guji')
    await waitFor(() => expect(shown(LABEL_METHOD)).toBe('Hoffmann'))
    expect(shown(LABEL_DEVICE)).toBe('Kalita')
    expect(shown(LABEL_GRINDER)).toBe('Comandante')
    expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate('2026-11-20'))
    expect(api.latest).toHaveBeenCalledWith('coffee-guji')

    await fillRecipe()
    await type(LABEL_NOTES, 'Juicy')
    const listReads = jest.mocked(api.list).mock.calls.length
    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))

    await waitFor(() =>
      expect(screen.queryByTestId(POUR_OVER_FORM_TEST_ID)).toBeNull(),
    )
    expect(api.create).toHaveBeenCalledTimes(1)
    expect(api.create).toHaveBeenCalledWith({
      coffeeId: 'coffee-guji',
      methodId: 'method-hoffmann',
      grinderId: 'grinder-comandante',
      brewingDeviceId: 'device-kalita',
      roastDate: '2026-11-20',
      dose: '15.5',
      water: '250',
      time: 165,
      waterTemp: 94,
      brewEnvironment: null,
      grindSetting: '24 clicks',
      notes: 'Juicy',
    })
    // Back on the log, which reads the new brew.
    expect(jest.mocked(api.list).mock.calls.length).toBeGreaterThan(listReads)
    expect(screen.getByTestId(LOG_BREW_TEST_ID)).toBeTruthy()
  })

  it('types and logs a water temperature below zero and moves on with the return key', async () => {
    const focus = jest.spyOn(TextInput.prototype, 'focus')
    const api = fakeApi()
    try {
      await openForm(api)
      await pick(LABEL_COFFEE, 'coffee-guji')
      await pick(LABEL_METHOD, 'method-hoffmann')
      await pick(LABEL_GRINDER, 'grinder-ode')
      await pick(LABEL_DEVICE, 'device-v60')
      await fillRecipe()
      const temp = screen.getByTestId(fieldTestId(LABEL_WATER_TEMP))
      expect(temp.props.keyboardType).toBe('numbers-and-punctuation')
      await type(LABEL_WATER_TEMP, '-2')

      await fireEvent(
        screen.getByTestId(fieldTestId(LABEL_WATER)),
        'submitEditing',
      )
      await fireEvent(temp, 'submitEditing')
      expect(focus.mock.contexts.map((input) => input.props.testID)).toEqual([
        fieldTestId(LABEL_BREW_MINUTES),
        fieldTestId(LABEL_GRIND),
      ])
      const grind = screen.getByTestId(fieldTestId(LABEL_GRIND))
      expect(grind.props.returnKeyType).toBe('done')
      expect(grind.props.submitBehavior).toBe('blurAndSubmit')
      expect(
        screen.getByTestId(POUR_OVER_FORM_TEST_ID).props.keyboardDismissMode,
      ).toBe('interactive')
    } finally {
      focus.mockRestore()
    }

    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1))
    expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({ waterTemp: -2 }),
    )
  })

  it('opens a signed number keyboard for Water Temp on Android', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android')
    try {
      await openForm(fakeApi())
      expect(
        screen.getByTestId(fieldTestId(LABEL_WATER_TEMP)).props.keyboardType,
      ).toBe('numeric')
    } finally {
      platform.restore()
    }
  })

  it('clears the errors of fields a prefill fills in', async () => {
    const api = fakeApi({
      latest: jest.fn(() =>
        Promise.resolve({
          methodId: 'method-hoffmann',
          grinderId: 'grinder-ode',
          brewingDeviceId: 'device-kalita',
          roastDate: null,
        }),
      ),
    })
    await openForm(api)
    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
    expect(screen.getByText(SELECT_METHOD_ERROR)).toBeTruthy()

    await pick(LABEL_COFFEE, 'coffee-guji')
    await waitFor(() => expect(shown(LABEL_METHOD)).toBe('Hoffmann'))

    expect(screen.queryByText(SELECT_METHOD_ERROR)).toBeNull()
    expect(screen.queryByText(SELECT_GRINDER_ERROR)).toBeNull()
    expect(screen.queryByText(SELECT_DEVICE_ERROR)).toBeNull()
    // Fields the prefill left empty keep theirs.
    expect(screen.getByText(ENTER_A_GRIND_SETTING)).toBeTruthy()
  })

  it('clears a roast date error when another coffee is chosen', async () => {
    const now = new Date()
    const afterToday = calendarDateFromLocalDate(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2, 12),
    )
    const api = fakeApi({
      latest: jest.fn((coffeeId: string) =>
        Promise.resolve(
          coffeeId === 'coffee-guji'
            ? {
                methodId: 'method-hoffmann',
                grinderId: 'grinder-ode',
                brewingDeviceId: 'device-kalita',
                roastDate: afterToday,
              }
            : null,
        ),
      ),
    })
    await openForm(api)
    await pick(LABEL_COFFEE, 'coffee-guji')
    await waitFor(() =>
      expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate(afterToday)),
    )
    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
    expect(screen.getByText(ROAST_DATE_AFTER_BREW)).toBeTruthy()

    await pick(LABEL_COFFEE, 'coffee-nyeri')

    expect(shownDate(LABEL_ROAST_DATE)).toBe(SELECT_ROAST_DATE)
    expect(screen.queryByText(ROAST_DATE_AFTER_BREW)).toBeNull()
    expect(api.create).not.toHaveBeenCalled()
  })

  it('closes an unsaved calendar when another coffee is chosen, so its day cannot be saved to the new coffee', async () => {
    const api = fakeApi({
      latest: jest.fn(() => new Promise<null>(() => {})),
    })
    await openForm(api)
    await pick(LABEL_COFFEE, 'coffee-guji')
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

    await pick(LABEL_COFFEE, 'coffee-nyeri')

    expect(screen.queryByTestId(datePickerTestId(LABEL_ROAST_DATE))).toBeNull()
    expect(shownDate(LABEL_ROAST_DATE)).toBe(SELECT_ROAST_DATE)
  })

  it('keeps a roast date the user picked while prefill loads', async () => {
    let answer: () => void = () => {}
    const api = fakeApi({
      latest: jest.fn(
        () =>
          new Promise<{
            methodId: string
            grinderId: string
            brewingDeviceId: string
            roastDate: string
          }>(
            (resolve) =>
              (answer = () =>
                resolve({
                  methodId: 'method-hoffmann',
                  grinderId: 'grinder-ode',
                  brewingDeviceId: 'device-kalita',
                  roastDate: '2026-11-20',
                })),
          ),
      ),
    })
    await openForm(api)
    await pick(LABEL_COFFEE, 'coffee-guji')
    await pickDate(LABEL_ROAST_DATE, '2026-11-02')
    expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate('2026-11-02'))

    await act(() => answer())
    await waitFor(() => expect(shown(LABEL_METHOD)).toBe('Hoffmann'))

    expect(shownDate(LABEL_ROAST_DATE)).toBe(formatCalendarDate('2026-11-02'))
  })

  it('caps the grind setting, notes and a new method name at their saved lengths', async () => {
    await openForm(fakeApi())

    expect(screen.getByTestId(fieldTestId(LABEL_GRIND)).props.maxLength).toBe(
      NAME_MAX_LENGTH,
    )
    expect(screen.getByTestId(fieldTestId(LABEL_NOTES)).props.maxLength).toBe(
      NOTES_MAX_LENGTH,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId(LABEL_METHOD)))
    expect(
      screen.getByTestId(selectSearchTestId(LABEL_METHOD)).props.maxLength,
    ).toBe(NAME_MAX_LENGTH)
  })

  it('logs once when Log is pressed twice before the save answers', async () => {
    let finish: () => void = () => {}
    const api = fakeApi({
      create: jest.fn(() => new Promise<void>((resolve) => (finish = resolve))),
    })
    await openForm(api)
    await pick(LABEL_COFFEE, 'coffee-nyeri')
    await pick(LABEL_METHOD, 'method-standard')
    await pick(LABEL_GRINDER, 'grinder-ode')
    await pick(LABEL_DEVICE, 'device-v60')
    await fillRecipe()

    const log = screen.getByTestId(POUR_OVER_LOG_TEST_ID)
    await act(() => {
      void fireEvent.press(log)
      void fireEvent.press(log)
    })
    await act(() => finish())

    expect(api.create).toHaveBeenCalledTimes(1)
  })

  it('adds a method the list does not have and selects it', async () => {
    const api = fakeApi()
    await openForm(api)

    await fireEvent.press(screen.getByTestId(selectTriggerTestId(LABEL_METHOD)))
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId(LABEL_METHOD)),
      'Tetsu 4:6',
    )
    await fireEvent.press(screen.getByTestId(selectAddTestId(LABEL_METHOD)))

    await waitFor(() => expect(shown(LABEL_METHOD)).toBe('Tetsu 4:6'))
    expect(api.addMethod).toHaveBeenCalledWith('Tetsu 4:6')
  })

  it("shows the server's refusal and lets the user try again", async () => {
    const refusal = Object.assign(new Error('Brewing device not found'), {
      data: { code: 'NOT_FOUND' },
    })
    const api = fakeApi({
      create: jest
        .fn()
        .mockRejectedValueOnce(refusal)
        .mockResolvedValueOnce(undefined),
    })
    await openForm(api)
    await pick(LABEL_COFFEE, 'coffee-nyeri')
    await pick(LABEL_METHOD, 'method-standard')
    await pick(LABEL_GRINDER, 'grinder-ode')
    await pick(LABEL_DEVICE, 'device-v60')
    await fillRecipe()

    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
    expect(await screen.findByTestId(POUR_OVER_FORM_ERROR_TEST_ID)).toBeTruthy()
    expect(screen.getByText('Brewing device not found')).toBeTruthy()

    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
    await waitFor(() =>
      expect(screen.queryByTestId(POUR_OVER_FORM_TEST_ID)).toBeNull(),
    )
    expect(api.create).toHaveBeenCalledTimes(2)
  })

  it('keeps Log off when a save may have gone through', async () => {
    // No tRPC code: the response was lost, so the brew may be saved.
    const api = fakeApi({
      create: jest.fn(() =>
        Promise.reject(new Error('Network request failed')),
      ),
    })
    await openForm(api)
    await pick(LABEL_COFFEE, 'coffee-nyeri')
    await pick(LABEL_METHOD, 'method-standard')
    await pick(LABEL_GRINDER, 'grinder-ode')
    await pick(LABEL_DEVICE, 'device-v60')
    await fillRecipe()

    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
    expect(await screen.findByText(SAVE_MAY_HAVE_GONE_THROUGH)).toBeTruthy()
    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
    expect(api.create).toHaveBeenCalledTimes(1)

    // Back stays open, so the user can check the log.
    await fireEvent.press(screen.getByText(BACK))
    expect(await screen.findByTestId(LOG_BREW_TEST_ID)).toBeTruthy()
  })

  it('retries a failed refresh of the list, not the next page', async () => {
    let fail = false
    const list = jest.fn((offset: number) =>
      fail
        ? Promise.reject(new Error('offline'))
        : // A second page exists, so the wrong retry would ask for it.
          Promise.resolve({ items: offset === 0 ? [BREW] : [], total: 2 }),
    )
    const api = fakeApi({ list })
    await openForm(api)
    await pick(LABEL_COFFEE, 'coffee-nyeri')
    await pick(LABEL_METHOD, 'method-standard')
    await pick(LABEL_GRINDER, 'grinder-ode')
    await pick(LABEL_DEVICE, 'device-v60')
    await fillRecipe()
    // The save's refresh of the list fails.
    fail = true
    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
    expect(await screen.findByText(ERROR_LOAD_POUR_OVER)).toBeTruthy()

    fail = false
    const reads = list.mock.calls.length
    await fireEvent.press(screen.getByText(TRY_AGAIN))

    await waitFor(() =>
      expect(screen.queryByText(ERROR_LOAD_POUR_OVER)).toBeNull(),
    )
    expect(list.mock.calls.slice(reads).map(([offset]) => offset)).toEqual([0])
  })

  it('keeps the user on the form while a brew is being saved', async () => {
    let finish: () => void = () => {}
    const api = fakeApi({
      create: jest.fn(() => new Promise<void>((resolve) => (finish = resolve))),
    })
    await openForm(api)
    await pick(LABEL_COFFEE, 'coffee-nyeri')
    await pick(LABEL_METHOD, 'method-standard')
    await pick(LABEL_GRINDER, 'grinder-ode')
    await pick(LABEL_DEVICE, 'device-v60')
    await fillRecipe()
    expect(backSwipeEnabled(screen)).toBe(true)

    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
    expect(screen.queryByTestId(SIGN_OUT_TEST_ID)).toBeNull()
    expect(backSwipeEnabled(screen)).toBe(false)
    await act(() => finish())
    await waitFor(() =>
      expect(screen.queryByTestId(POUR_OVER_FORM_TEST_ID)).toBeNull(),
    )
    await act(() => router.navigate('/account'))
    expect(await screen.findByTestId(SIGN_OUT_TEST_ID)).toBeEnabled()
  })
})

describe('Pour Over save under a linked screen', () => {
  async function startSave() {
    let finish: () => void = () => {}
    const api = fakeApi({
      create: jest.fn(() => new Promise<void>((resolve) => (finish = resolve))),
    })
    await openForm(api)
    await pick(LABEL_COFFEE, 'coffee-nyeri')
    await pick(LABEL_METHOD, 'method-standard')
    await pick(LABEL_GRINDER, 'grinder-ode')
    await pick(LABEL_DEVICE, 'device-v60')
    await fillRecipe()
    await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
    return () => finish()
  }

  it('leaves a screen a link opened over it open when the save lands', async () => {
    const finish = await startSave()
    await act(() => router.push('/coffees/new'))
    await screen.findByTestId(COFFEE_FORM_TEST_ID)

    await act(() => finish())
    await waitFor(() => expect(screen).toHavePathname('/coffees/new'))
    expect(screen.getByTestId(COFFEE_FORM_TEST_ID)).toBeTruthy()

    await act(() => router.back())
    await waitFor(() => expect(screen).toHavePathname('/'))
    expect(screen.queryByTestId(POUR_OVER_FORM_TEST_ID)).toBeNull()
  })

  it('keeps Sign Out off when a link leaves the form mid-save', async () => {
    const finish = await startSave()
    await act(() => router.navigate('/account'))
    expect(screen.queryByTestId(POUR_OVER_FORM_TEST_ID)).toBeNull()
    expect(screen.getByTestId(SIGN_OUT_TEST_ID)).toBeDisabled()

    await act(() => finish())
    await waitFor(() =>
      expect(screen.getByTestId(SIGN_OUT_TEST_ID)).toBeEnabled(),
    )
  })

  it('keeps its own lock when another brew form opens and closes over it', async () => {
    await startSave()
    await act(() => router.push('/log-brew/aeropress'))
    await act(() => router.back())

    await waitFor(() => expect(screen).toHavePathname('/log-brew/pourover'))
    expect(backSwipeEnabled(screen)).toBe(false)
  })
})

// The app's own cache settings, which keep a list's rows while it is off
// screen; the test client drops them at once.
function appLikeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  })
}

const row = (id: string): PourOverRow => ({ ...BREW, id })

describe('Pour Over list paging and refresh', () => {
  it('pages on from where the shown rows end', async () => {
    const client = appLikeClient()
    const first = Array.from({ length: 20 }, (_, i) => row(`brew-${i}`))
    const list = jest.fn((offset: number) =>
      Promise.resolve({
        items: offset === 0 ? first : [row('brew-20')],
        total: 21,
      }),
    )
    try {
      await render(
        <QueryClientProvider client={client}>
          <MethodBrewList
            dialedIn={idleDialedInApi}
            kind={POUR_OVER}
            api={fakeApi({ list })}
            userId="user-ada"
            onLog={() => {}}
            onOpen={() => {}}
            canLog
            filters={NO_BREW_FILTERS}
            onClearFilters={() => {}}
          />
        </QueryClientProvider>,
      )
      await screen.findByTestId(`${POUR_OVER_ROW_TEST_ID_PREFIX}brew-0`)
      await fireEvent.press(screen.getByText(LOAD_MORE_SHOTS))

      // The next page starts after the 20 rows shown, and nothing offers a third.
      await waitFor(() =>
        expect(screen.queryByText(LOAD_MORE_SHOTS)).toBeNull(),
      )
      expect(list.mock.calls.map(([offset]) => offset)).toEqual([0, 20])
    } finally {
      client.clear()
    }
  })

  it('retries a failed refresh, not the next page', async () => {
    const client = appLikeClient()
    let mode: 'old' | 'fail' | 'new' = 'old'
    const list = jest.fn(() =>
      mode === 'fail'
        ? Promise.reject(new Error('offline'))
        : Promise.resolve({
            items: [mode === 'old' ? BREW : row('brew-new')],
            total: 1,
          }),
    )
    try {
      await render(
        <QueryClientProvider client={client}>
          <MethodBrewList
            dialedIn={idleDialedInApi}
            kind={POUR_OVER}
            api={fakeApi({ list })}
            userId="user-ada"
            onLog={() => {}}
            onOpen={() => {}}
            canLog
            filters={NO_BREW_FILTERS}
            onClearFilters={() => {}}
          />
        </QueryClientProvider>,
      )
      await screen.findByTestId(`${POUR_OVER_ROW_TEST_ID_PREFIX}${BREW.id}`)
      mode = 'fail'
      await act(async () => {
        await client.refetchQueries({ queryKey: ['pour-over-brews'] })
      })
      expect(await screen.findByText(ERROR_LOAD_POUR_OVER)).toBeTruthy()
      // The rows already shown stay while the refresh is down, but they may
      // be stale, so logging waits for a good read.
      expect(
        screen.getByTestId(`${POUR_OVER_ROW_TEST_ID_PREFIX}${BREW.id}`),
      ).toBeTruthy()
      expect(
        screen.getByTestId(LOG_BREW_TEST_ID).props.accessibilityState?.disabled,
      ).toBe(true)

      mode = 'new'
      await fireEvent.press(screen.getByText(TRY_AGAIN))

      expect(
        await screen.findByTestId(`${POUR_OVER_ROW_TEST_ID_PREFIX}brew-new`),
      ).toBeTruthy()
      expect(screen.queryByText(ERROR_LOAD_POUR_OVER)).toBeNull()
      expect(
        screen.getByTestId(LOG_BREW_TEST_ID).props.accessibilityState?.disabled,
      ).toBeFalsy()
    } finally {
      client.clear()
    }
  })

  it('holds Log Brew while a failed first read is retried', async () => {
    const client = appLikeClient()
    let finish: () => void = () => {}
    const list = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementationOnce(
        () =>
          new Promise<{ items: Array<PourOverRow>; total: number }>(
            (resolve) => (finish = () => resolve({ items: [BREW], total: 1 })),
          ),
      )
    try {
      await render(
        <QueryClientProvider client={client}>
          <MethodBrewList
            dialedIn={idleDialedInApi}
            kind={POUR_OVER}
            api={fakeApi({ list })}
            userId="user-ada"
            onLog={() => {}}
            onOpen={() => {}}
            canLog
            filters={NO_BREW_FILTERS}
            onClearFilters={() => {}}
          />
        </QueryClientProvider>,
      )
      expect(await screen.findByText(ERROR_LOAD_POUR_OVER)).toBeTruthy()
      await fireEvent.press(screen.getByText(TRY_AGAIN))
      await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
      // The retry has no rows to show yet, so there is nothing to log against.
      expect(
        screen.getByTestId(LOG_BREW_TEST_ID).props.accessibilityState?.disabled,
      ).toBe(true)

      await act(() => finish())
      await waitFor(() =>
        expect(
          screen.getByTestId(LOG_BREW_TEST_ID).props.accessibilityState
            ?.disabled,
        ).toBeFalsy(),
      )
    } finally {
      client.clear()
    }
  })

  it('holds Log Brew while the list is refreshing', async () => {
    const client = appLikeClient()
    const key = ['pour-over-brews', 'user-ada', NO_BREW_FILTERS]
    // The list from before a save that may have gone through, now stale.
    // A second page exists, so Load more is offered.
    client.setQueryData(key, {
      pages: [{ items: [BREW], total: 2 }],
      pageParams: [0],
    })
    await client.invalidateQueries({ queryKey: key, refetchType: 'none' })
    let finish: () => void = () => {}
    const list = jest.fn(
      () =>
        new Promise<{ items: Array<PourOverRow>; total: number }>(
          (resolve) => (finish = () => resolve({ items: [BREW], total: 1 })),
        ),
    )
    try {
      await render(
        <QueryClientProvider client={client}>
          <MethodBrewList
            dialedIn={idleDialedInApi}
            kind={POUR_OVER}
            api={fakeApi({ list })}
            userId="user-ada"
            onLog={() => {}}
            onOpen={() => {}}
            canLog
            filters={NO_BREW_FILTERS}
            onClearFilters={() => {}}
          />
        </QueryClientProvider>,
      )
      await waitFor(() => expect(list).toHaveBeenCalled())
      expect(screen.getByLabelText(REFRESHING_POUR_OVER)).toBeTruthy()
      expect(
        screen.getByTestId(LOG_BREW_TEST_ID).props.accessibilityState?.disabled,
      ).toBe(true)
      // Paging on would cancel the refresh and keep the old first page.
      await fireEvent.press(screen.getByText(LOAD_MORE_SHOTS))
      expect(list).toHaveBeenCalledTimes(1)

      await act(() => finish())
      await waitFor(() =>
        expect(
          screen.getByTestId(LOG_BREW_TEST_ID).props.accessibilityState
            ?.disabled,
        ).toBeFalsy(),
      )
      expect(screen.queryByLabelText(REFRESHING_POUR_OVER)).toBeNull()
    } finally {
      client.clear()
    }
  })

  it('refreshes the list after a save that may have gone through', async () => {
    const client = appLikeClient()
    client.setQueryData(['pour-over-brews', 'user-ada', NO_BREW_FILTERS], {
      pages: [{ items: [BREW], total: 1 }],
      pageParams: [0],
    })
    const api = fakeApi({
      create: jest.fn(() =>
        Promise.reject(new Error('Network request failed')),
      ),
    })
    try {
      await renderWithPicker(
        <QueryClientProvider client={client}>
          <MethodBrewForm
            dialedIn={idleDialedInApi}
            kind={POUR_OVER}
            api={api}
            userId="user-ada"
            onSaved={() => {}}
            onBack={() => {}}
          />
        </QueryClientProvider>,
      )
      await waitFor(() =>
        expect(
          screen.getByTestId(selectTriggerTestId(LABEL_COFFEE)).props
            .accessibilityState?.disabled,
        ).toBeFalsy(),
      )
      await pick(LABEL_COFFEE, 'coffee-nyeri')
      await pick(LABEL_METHOD, 'method-standard')
      await pick(LABEL_GRINDER, 'grinder-ode')
      await pick(LABEL_DEVICE, 'device-v60')
      await fillRecipe()
      await fireEvent.press(screen.getByTestId(POUR_OVER_LOG_TEST_ID))
      await screen.findByText(SAVE_MAY_HAVE_GONE_THROUGH)

      // Back must not show the list from before the save.
      expect(
        client.getQueryState(['pour-over-brews', 'user-ada', NO_BREW_FILTERS])
          ?.isInvalidated,
      ).toBe(true)
    } finally {
      client.clear()
    }
  })
})
