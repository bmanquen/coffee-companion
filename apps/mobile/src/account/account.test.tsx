import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { router } from 'expo-router'
import { SIGN_OUT } from '../auth/copy'
import { BACK, EQUIPMENT_LIST_TEST_ID } from '../equipment/copy'
import { idleEquipmentApi } from '../equipment/types'
import { SHOT_LIST_TEST_ID, TRY_AGAIN } from '../espresso/copy'
import { writeHostTreeArtifacts } from '../test/host-tree'
import { QueryProvider } from '../query'
import { SignedInHome, openTab, renderApp } from '../test/render-app'
import { SIGN_OUT_TEST_ID } from '../welcome'
import {
  ACCOUNT_CONFIRM_DELETE_TEST_ID,
  ACCOUNT_DELETE_TEST_ID,
  ACCOUNT_EQUIPMENT_TEST_ID,
  ACCOUNT_PLAN_TEST_ID,
  ACCOUNT_SCREEN_TEST_ID,
  CANCEL,
  ERROR_LOAD_ACCOUNT,
  ERROR_RESTORE_ACCOUNT,
  RESTORE_SCREEN_TEST_ID,
  RESTORE_TEST_ID,
} from './copy'
import { AccountScreen } from './AccountScreen'
import type { EquipmentApi } from '../equipment/types'
import type { AccountApi, AccountPlan } from './types'

const FREE: AccountPlan = {
  plan: 'free',
  subscription: null,
  grant: null,
  endedGrant: null,
}

function fakeAccount(
  plan: AccountPlan = FREE,
  overrides: Partial<AccountApi> = {},
) {
  const api: AccountApi = {
    plan: jest.fn(() => Promise.resolve(plan)),
    personDeleteConfigured: jest.fn(() => Promise.resolve(false)),
    remove: jest.fn(() => Promise.resolve()),
    restore: jest.fn(() => Promise.resolve()),
    ...overrides,
  }
  return api
}

const equipment: EquipmentApi = {
  ...idleEquipmentApi,
  list: () =>
    Promise.resolve({
      grinders: [{ id: 'grinder-ode', name: 'Ode', brand: 'Fellow' }],
      devices: [],
    }),
}

async function openAccount(
  account: AccountApi,
  { onSignOut = () => {} }: { onSignOut?: () => void } = {},
) {
  const view = await renderApp(
    <SignedInHome
      userId="user-ada"
      name="Ada Lovelace"
      onSignOut={onSignOut}
      account={account}
      equipment={equipment}
    />,
  )
  await openTab('/account')
  await screen.findByTestId(ACCOUNT_SCREEN_TEST_ID)
  return view
}

describe('Account tab', () => {
  it('shows who is signed in, their Plan, and their Subscription', async () => {
    const view = await openAccount(
      fakeAccount({
        ...FREE,
        plan: 'pro',
        subscription: { plan: 'pro', endsAt: null },
      }),
    )

    expect(screen.getByText('Ada Lovelace')).toBeTruthy()
    expect(screen.getByText('user-ada@example.com')).toBeTruthy()
    expect(await screen.findByText('Pro, renewing')).toBeTruthy()
    expect(screen.getByTestId(ACCOUNT_PLAN_TEST_ID)).toHaveTextContent(
      'Plan Pro',
    )
    expect(screen.getByTestId(SIGN_OUT_TEST_ID)).toHaveTextContent(SIGN_OUT)
    expect(screen.queryByText(/See plans|Manage subscription/)).toBeNull()
    writeHostTreeArtifacts(view)
  })

  it('says when a cancelled Subscription ends', async () => {
    await openAccount(
      fakeAccount({
        ...FREE,
        plan: 'pro',
        subscription: { plan: 'pro', endsAt: new Date('2027-03-01T12:00:00Z') },
      }),
    )

    expect(await screen.findByText('Pro until March 1, 2027')).toBeTruthy()
  })

  it('says when a Grant ends and what comes after it', async () => {
    await openAccount(
      fakeAccount({
        ...FREE,
        plan: 'proPlus',
        grant: {
          plan: 'proPlus',
          endsAt: new Date('2027-01-15T12:00:00Z'),
          afterThat: 'pro',
        },
      }),
    )

    expect(
      await screen.findByText(
        "You're on Pro+ until January 15, 2027. After that, you'll be on Pro. This plan was added to your account, so there's no billing to manage.",
      ),
    ).toBeTruthy()
  })

  it('says when a Grant ended', async () => {
    await openAccount(
      fakeAccount({
        ...FREE,
        endedGrant: { plan: 'pro', endedAt: new Date('2026-11-02T12:00:00Z') },
      }),
    )

    expect(
      await screen.findByText('Your Pro plan ended on November 2, 2026.'),
    ).toBeTruthy()
    expect(screen.getByTestId(ACCOUNT_PLAN_TEST_ID)).toHaveTextContent(
      'Plan Free',
    )
  })

  it('retries a Plan that failed to load', async () => {
    const plan = jest
      .fn<Promise<AccountPlan>, []>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(FREE)
    await openAccount(fakeAccount(FREE, { plan }))

    expect(await screen.findByText(ERROR_LOAD_ACCOUNT)).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: TRY_AGAIN }))

    expect(
      await screen.findByText("You don't have a subscription."),
    ).toBeTruthy()
    expect(screen.queryByText(ERROR_LOAD_ACCOUNT)).toBeNull()
  })

  it('opens Equipment over the tabs, with Back to Account', async () => {
    await openAccount(fakeAccount())

    await fireEvent.press(screen.getByTestId(ACCOUNT_EQUIPMENT_TEST_ID))
    expect(await screen.findByTestId(EQUIPMENT_LIST_TEST_ID)).toBeTruthy()
    expect(screen).toHavePathname('/equipment')
    expect(await screen.findByText('Fellow Ode')).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: BACK }))
    expect(await screen.findByTestId(ACCOUNT_SCREEN_TEST_ID)).toBeTruthy()
    expect(screen).toHavePathname('/account')
  })

  it('signs out from Account', async () => {
    const onSignOut = jest.fn()
    await openAccount(fakeAccount(), { onSignOut })

    await fireEvent.press(screen.getByTestId(SIGN_OUT_TEST_ID))

    expect(onSignOut).toHaveBeenCalledTimes(1)
  })

  it('confirms a delete with what it cancels, then deletes and signs out', async () => {
    const onSignOut = jest.fn()
    const account = fakeAccount(
      { ...FREE, plan: 'pro', subscription: { plan: 'pro', endsAt: null } },
      { personDeleteConfigured: jest.fn(() => Promise.resolve(true)) },
    )
    await openAccount(account, { onSignOut })

    await fireEvent.press(await screen.findByTestId(ACCOUNT_DELETE_TEST_ID))
    expect(
      await screen.findByText(
        "Your account data is kept for 30 days, then deleted. You can restore it during that time. Your Subscription is cancelled now, and any time you've already paid for will not be refunded. Your PostHog profile is deleted when those 30 days end.",
      ),
    ).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: CANCEL }))
    expect(screen.queryByTestId(ACCOUNT_CONFIRM_DELETE_TEST_ID)).toBeNull()
    expect(account.remove).not.toHaveBeenCalled()

    await fireEvent.press(screen.getByTestId(ACCOUNT_DELETE_TEST_ID))
    await fireEvent.press(
      await screen.findByTestId(ACCOUNT_CONFIRM_DELETE_TEST_ID),
    )

    await waitFor(() => expect(onSignOut).toHaveBeenCalledTimes(1))
    expect(account.remove).toHaveBeenCalledTimes(1)
  })

  it("keeps the account and shows the server's reason when a delete is refused", async () => {
    const onSignOut = jest.fn()
    const refusal = Object.assign(
      new Error(
        'We could not cancel your Subscription, so your account was not deleted. Try again.',
      ),
      { data: { code: 'PRECONDITION_FAILED' } },
    )
    await openAccount(
      fakeAccount(FREE, { remove: jest.fn(() => Promise.reject(refusal)) }),
      { onSignOut },
    )

    await fireEvent.press(await screen.findByTestId(ACCOUNT_DELETE_TEST_ID))
    await fireEvent.press(
      await screen.findByTestId(ACCOUNT_CONFIRM_DELETE_TEST_ID),
    )

    expect(
      await screen.findByText(
        'We could not cancel your Subscription, so your account was not deleted. Try again.',
      ),
    ).toBeTruthy()
    expect(onSignOut).not.toHaveBeenCalled()
    expect(screen.getByTestId(ACCOUNT_CONFIRM_DELETE_TEST_ID)).toBeTruthy()
  })

  it('offers no delete until the Plan is known', async () => {
    await openAccount(
      fakeAccount(FREE, { plan: () => new Promise<AccountPlan>(() => {}) }),
    )

    expect(screen.getByTestId(ACCOUNT_DELETE_TEST_ID)).toBeDisabled()
  })

  it('keeps the final delete off while a Shot or Brew save is out', async () => {
    const account = fakeAccount()
    const screenFor = (saving: boolean) => (
      <QueryProvider>
        <AccountScreen
          api={account}
          userId="user-ada"
          name="Ada Lovelace"
          email="ada@example.com"
          saving={saving}
          signOutError={null}
          onSignOut={() => {}}
          onOpenEquipment={() => {}}
        />
      </QueryProvider>
    )
    const view = await render(screenFor(false))
    await waitFor(() =>
      expect(screen.getByTestId(ACCOUNT_DELETE_TEST_ID)).toBeEnabled(),
    )
    await fireEvent.press(screen.getByTestId(ACCOUNT_DELETE_TEST_ID))

    await view.rerender(screenFor(true))
    expect(screen.getByTestId(ACCOUNT_CONFIRM_DELETE_TEST_ID)).toBeDisabled()
    await fireEvent.press(screen.getByTestId(ACCOUNT_CONFIRM_DELETE_TEST_ID))
    expect(account.remove).not.toHaveBeenCalled()
  })

  it('keeps Sign Out and Delete off while a delete is out', async () => {
    await openAccount(
      fakeAccount(FREE, { remove: () => new Promise<void>(() => {}) }),
    )

    await fireEvent.press(await screen.findByTestId(ACCOUNT_DELETE_TEST_ID))
    await fireEvent.press(
      await screen.findByTestId(ACCOUNT_CONFIRM_DELETE_TEST_ID),
    )

    expect(screen.getByTestId(SIGN_OUT_TEST_ID)).toBeDisabled()
    expect(screen.getByTestId(ACCOUNT_CONFIRM_DELETE_TEST_ID)).toBeDisabled()
  })
})

describe('Restore account', () => {
  const deletedAt = new Date('2026-12-01T12:00:00Z')

  function pending(account: AccountApi, onRefreshSession = () => {}) {
    return (
      <SignedInHome
        userId="user-ada"
        name="Ada Lovelace"
        deletedAt={deletedAt}
        onRefreshSession={onRefreshSession}
        account={account}
      />
    )
  }

  it('shows only the restore screen for an account waiting to be deleted', async () => {
    const view = await renderApp(pending(fakeAccount()), {
      initialUrl: '/coffees',
    })

    expect(await screen.findByTestId(RESTORE_SCREEN_TEST_ID)).toBeTruthy()
    expect(
      screen.getByText(
        'Restore your account before December 31, 2026 to keep it. Your account data will be deleted on or after that day.',
      ),
    ).toBeTruthy()
    expect(screen.getByText(/Your Subscription stays cancelled/)).toBeTruthy()
    expect(screen.queryByTestId(SHOT_LIST_TEST_ID)).toBeNull()
    expect(screen.getByTestId(SIGN_OUT_TEST_ID)).toBeTruthy()
    writeHostTreeArtifacts(view)
  })

  it('restores the account and reads the session again', async () => {
    const onRefreshSession = jest.fn()
    const account = fakeAccount()
    const view = await renderApp(pending(account, onRefreshSession))

    await fireEvent.press(await screen.findByTestId(RESTORE_TEST_ID))
    await waitFor(() => expect(onRefreshSession).toHaveBeenCalledTimes(1))
    expect(account.restore).toHaveBeenCalledTimes(1)

    await view.rerender(
      <SignedInHome userId="user-ada" name="Ada Lovelace" account={account} />,
    )
    expect(await screen.findByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()
    expect(screen.queryByTestId(RESTORE_SCREEN_TEST_ID)).toBeNull()
  })

  it('stays on the restore screen when a restore fails', async () => {
    const onRefreshSession = jest.fn(() => {
      throw new Error('The session still reads the account as deleted')
    })
    await renderApp(
      pending(
        fakeAccount(FREE, {
          restore: jest.fn(() => Promise.reject(new Error('offline'))),
        }),
        onRefreshSession,
      ),
    )

    await fireEvent.press(await screen.findByTestId(RESTORE_TEST_ID))

    expect(await screen.findByText(ERROR_RESTORE_ACCOUNT)).toBeTruthy()
    expect(screen.getByTestId(RESTORE_TEST_ID)).toBeEnabled()
  })

  it('treats a restore whose answer was lost as done once the session reads it live', async () => {
    const onRefreshSession = jest.fn()
    const account = fakeAccount(FREE, {
      restore: jest.fn(() =>
        Promise.reject(new Error('Network request failed')),
      ),
    })
    await renderApp(pending(account, onRefreshSession))

    await fireEvent.press(await screen.findByTestId(RESTORE_TEST_ID))

    await waitFor(() => expect(onRefreshSession).toHaveBeenCalledTimes(1))
    expect(screen.queryByText(ERROR_RESTORE_ACCOUNT)).toBeNull()
    expect(account.restore).toHaveBeenCalledTimes(1)
  })

  it('reads the session again without restoring twice when the first read fails', async () => {
    const onRefreshSession = jest.fn().mockImplementationOnce(() => {
      throw new Error('get-session 503')
    })
    const account = fakeAccount()
    await renderApp(pending(account, onRefreshSession))

    await fireEvent.press(await screen.findByTestId(RESTORE_TEST_ID))
    expect(await screen.findByText(ERROR_RESTORE_ACCOUNT)).toBeTruthy()

    await fireEvent.press(screen.getByTestId(RESTORE_TEST_ID))
    await waitFor(() => expect(onRefreshSession).toHaveBeenCalledTimes(2))
    expect(account.restore).toHaveBeenCalledTimes(1)
  })

  it('keeps a link opened while pending on the restore screen', async () => {
    await renderApp(pending(fakeAccount()), {
      initialUrl: '/equipment/grinder/grinder-ode',
    })
    await act(() => router.navigate('/account'))

    expect(screen.getByTestId(RESTORE_SCREEN_TEST_ID)).toBeTruthy()
    expect(screen.queryByTestId(ACCOUNT_SCREEN_TEST_ID)).toBeNull()
  })
})
