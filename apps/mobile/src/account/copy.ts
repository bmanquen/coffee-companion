import { restoreDeadline } from '@coffee-companion/api/lib/account-restore-window'
import { planName, storeDeleteLine } from '@coffee-companion/api/lib/plan'
import type {
  CurrentGrant,
  EndedGrant,
  Store,
} from '@coffee-companion/api/lib/plan'
import type { AccountPlan, StorePackage } from './types'

export const TAB_ACCOUNT = 'Account'
export const TAB_ACCOUNT_TEST_ID = 'tab-account'
export const ACCOUNT_SCREEN_TEST_ID = 'account-screen'
export const ACCOUNT_EQUIPMENT_TEST_ID = 'account-equipment'
export const ACCOUNT_PLAN_TEST_ID = 'account-plan'
export const ACCOUNT_DELETE_TEST_ID = 'account-delete'
export const ACCOUNT_CONFIRM_DELETE_TEST_ID = 'account-confirm-delete'
export const ACCOUNT_CANCEL_DELETE_TEST_ID = 'account-cancel-delete'
export const ACCOUNT_SEE_PLANS_TEST_ID = 'account-see-plans'
export const ACCOUNT_MANAGE_TEST_ID = 'account-manage-subscription'
export const ACCOUNT_RESTORE_PURCHASES_TEST_ID = 'account-restore-purchases'
export const accountBuyTestId = (packageId: string) =>
  `account-buy-${packageId}`
export const RESTORE_SCREEN_TEST_ID = 'restore-account-screen'
export const RESTORE_TEST_ID = 'restore-account'

export const ACCOUNT = 'Account'
export const PLAN = 'Plan'
export const SUBSCRIPTION = 'Subscription'
export const EQUIPMENT_HINT = 'Grinders and Brewing Devices'
export const DELETE_ACCOUNT = 'Delete account'
export const DELETING_ACCOUNT = 'Deleting…'
export const CANCEL = 'Cancel'
export const DELETE_ACCOUNT_LINE =
  'Your account data is kept for 30 days, then deleted.'
export const SEE_PLANS = 'See plans'
export const MANAGE_SUBSCRIPTION = 'Manage subscription'
export const RESTORE_PURCHASES = 'Restore purchases'
export const RESTORING_PURCHASES = 'Restoring…'
export const BUYING = 'Subscribing…'
export const MANAGE_ON_WEB =
  'This Subscription is billed on the web, so you manage it there.'
const RENEWS = 'Pro renews automatically at the same price until you cancel it'
const renewalTermsIn: Record<Store, string> = {
  appStore: `${RENEWS} in your App Store subscriptions, at least a day before the period ends.`,
  playStore: `${RENEWS} in your Google Play subscriptions.`,
}
export function renewalTerms(store: Store) {
  return renewalTermsIn[store]
}
export const TERMS_OF_USE = 'Terms of Use'
export const PRIVACY_POLICY = 'Privacy Policy'
export const APPLE_TERMS_URL =
  'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/'
export const PURCHASE_PENDING =
  "Your purchase is being processed. Pro shows here once it's confirmed."
export const ERROR_BUY = "We couldn't finish your purchase. Try again."
export const ERROR_RESTORE_PURCHASES =
  "We couldn't restore your purchases. Try again."
export const RESTORE_ACCOUNT = 'Restore account'
export const RESTORING_ACCOUNT = 'Restoring…'
export const RESTORE_HEADING = 'Your account is waiting to be restored'
export const RESTORE_SUBSCRIPTION_LINE =
  "Your Subscription stays cancelled. Restoring your account does not start a new one, and any time you've already paid for will not be refunded."

export const LOADING_ACCOUNT = 'Loading account'
export const ERROR_LOAD_ACCOUNT = "We couldn't load your account. Try again."
export const ERROR_DELETE_ACCOUNT =
  "We couldn't delete your account. Try again."
export const ERROR_RESTORE_ACCOUNT =
  "We couldn't restore your account. Try again."

const CANCEL_LINE =
  "Your Subscription is cancelled now, and any time you've already paid for will not be refunded."
export function buyLabel({ period, price }: StorePackage) {
  return `${period === 'monthly' ? 'Pro monthly' : 'Pro yearly'} · ${price}`
}

const POSTHOG_LINE = 'Your PostHog profile is deleted when those 30 days end.'
const NO_BILLING =
  "This plan was added to your account, so there's no billing to manage."

export function day(date: Date) {
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function grantLine(grant: CurrentGrant) {
  const name = planName[grant.plan]
  if (!grant.endsAt) return `You're on ${name}. ${NO_BILLING}`
  const after = grant.afterThat
    ? ` After that, you'll be on ${planName[grant.afterThat]}.`
    : ''
  return `You're on ${name} until ${day(grant.endsAt)}.${after} ${NO_BILLING}`
}

function grantRestoreLine(grant: CurrentGrant, restoreBy: Date) {
  const name = planName[grant.plan]
  const before = `If you restore your account before ${day(restoreBy)}, your ${name} plan comes back with it`
  if (!grant.endsAt) return `${before}.`
  if (grant.afterThat) {
    return `${before} until ${day(grant.endsAt)}, and then you'll move to ${planName[grant.afterThat]}.`
  }
  return `${before}, as long as it hasn't ended by then.`
}

function endedLine(ended: EndedGrant) {
  return `Your ${planName[ended.plan]} plan ended on ${day(ended.endedAt)}.`
}

export function subscriptionLine({
  subscription,
  grant,
  endedGrant,
}: AccountPlan) {
  if (subscription) {
    const name = planName[subscription.plan]
    return subscription.endsAt
      ? `${name} until ${day(subscription.endsAt)}`
      : `${name}, renewing`
  }
  if (grant) return grantLine(grant)
  if (endedGrant) return endedLine(endedGrant)
  return "You don't have a subscription."
}

export function deleteConfirmation(
  { subscription, grant }: AccountPlan,
  personDeleteConfigured: boolean,
  now: Date,
) {
  return [
    `${DELETE_ACCOUNT_LINE} You can restore it during that time.`,
    subscription
      ? subscription.billedBy === 'stripe'
        ? CANCEL_LINE
        : storeDeleteLine(subscription.billedBy)
      : null,
    subscription?.alsoBilledBy
      ? storeDeleteLine(subscription.alsoBilledBy)
      : null,
    grant ? grantRestoreLine(grant, restoreDeadline(now)) : null,
    personDeleteConfigured ? POSTHOG_LINE : null,
  ]
    .filter((line) => line !== null)
    .join(' ')
}

export function restoreDeadlineLine(deletedAt: Date) {
  return `Restore your account before ${day(restoreDeadline(deletedAt))} to keep it. Your account data will be deleted on or after that day.`
}
