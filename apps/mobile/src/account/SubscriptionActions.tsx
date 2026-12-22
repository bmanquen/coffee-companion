import { billedByLine } from '@coffee-companion/api/lib/plan'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Linking, StyleSheet, View } from 'react-native'
import { Button } from '../ui/button'
import { ErrorBanner } from '../ui/fields'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  ACCOUNT_MANAGE_TEST_ID,
  ACCOUNT_RESTORE_PURCHASES_TEST_ID,
  ACCOUNT_SEE_PLANS_TEST_ID,
  APPLE_TERMS_URL,
  BUYING,
  ERROR_BUY,
  ERROR_RESTORE_PURCHASES,
  MANAGE_ON_WEB,
  MANAGE_SUBSCRIPTION,
  PRIVACY_POLICY,
  PURCHASE_PENDING,
  RESTORE_PURCHASES,
  RESTORING_PURCHASES,
  SEE_PLANS,
  TERMS_OF_USE,
  accountBuyTestId,
  buyLabel,
  renewalTerms,
} from './copy'
import type { AccountApi, AccountPlan, StoreOffer } from './types'

const STORE_OFFER_QUERY_KEY = 'store-offer'

export function SubscriptionActions({
  api,
  userId,
  plan,
  onPlanChanged,
}: {
  api: AccountApi
  userId: string
  plan: AccountPlan
  onPlanChanged: () => void
}) {
  const offer = useQuery({
    queryKey: [STORE_OFFER_QUERY_KEY, userId],
    queryFn: () => api.storeOffer(userId),
  })
  const buy = useMutation({
    mutationFn: (packageId: string) => api.buy(userId, packageId),
    onSuccess: (result) => {
      if (result !== 'cancelled') onPlanChanged()
    },
  })
  const restore = useMutation({
    mutationFn: () => api.restorePurchases(userId),
    onSuccess: onPlanChanged,
  })

  const { subscription, grant } = plan
  if (subscription) {
    const { billedBy } = subscription
    if (billedBy !== 'stripe') {
      return (
        <>
          <Text variant="muted">{billedByLine(billedBy)}</Text>
          <ManageButton onPress={() => void api.manageInStore(billedBy)} />
        </>
      )
    }
    return offer.data?.kind === 'web' ? (
      <ManageButton onPress={() => void api.openWeb('/account')} />
    ) : (
      <Text variant="muted">{MANAGE_ON_WEB}</Text>
    )
  }
  if (grant || !offer.data) return null

  return (
    <Offer
      offer={offer.data}
      busy={buy.isPending || restore.isPending}
      buying={buy.isPending}
      restoring={restore.isPending}
      pending={buy.data === 'pending'}
      error={
        buy.isError
          ? ERROR_BUY
          : restore.isError
            ? ERROR_RESTORE_PURCHASES
            : null
      }
      onSeePlans={() => void api.openWeb('/pricing')}
      onBuy={(packageId) => {
        restore.reset()
        buy.mutate(packageId)
      }}
      onRestore={() => {
        if (buy.data !== 'pending') buy.reset()
        restore.mutate()
      }}
      onOpenPrivacy={() => void api.openWeb('/privacy')}
    />
  )
}

function ManageButton({ onPress }: { onPress: () => void }) {
  return (
    <Button
      testID={ACCOUNT_MANAGE_TEST_ID}
      title={MANAGE_SUBSCRIPTION}
      variant="outline"
      style={styles.start}
      onPress={onPress}
    />
  )
}

function Offer({
  offer,
  busy,
  buying,
  restoring,
  pending,
  error,
  onSeePlans,
  onBuy,
  onRestore,
  onOpenPrivacy,
}: {
  offer: StoreOffer
  busy: boolean
  buying: boolean
  restoring: boolean
  pending: boolean
  error: string | null
  onSeePlans: () => void
  onBuy: (packageId: string) => void
  onRestore: () => void
  onOpenPrivacy: () => void
}) {
  switch (offer.kind) {
    case 'unavailable':
      return null
    case 'web':
      return (
        <View style={styles.offer}>
          <Button
            testID={ACCOUNT_SEE_PLANS_TEST_ID}
            title={SEE_PLANS}
            variant="outline"
            style={styles.start}
            onPress={onSeePlans}
          />
          {error ? <ErrorBanner message={error} /> : null}
          <RestoreButton
            busy={busy}
            restoring={restoring}
            onRestore={onRestore}
          />
        </View>
      )
    case 'inApp':
      return (
        <View style={styles.offer}>
          {offer.packages.map((storePackage) => (
            <Button
              key={storePackage.id}
              testID={accountBuyTestId(storePackage.id)}
              title={buying ? BUYING : buyLabel(storePackage)}
              accessibilityState={{ disabled: busy || pending, busy: buying }}
              disabled={busy || pending}
              onPress={() => onBuy(storePackage.id)}
            />
          ))}
          {pending ? <Text>{PURCHASE_PENDING}</Text> : null}
          {error ? <ErrorBanner message={error} /> : null}
          <Text variant="muted">{renewalTerms(offer.store)}</Text>
          <View style={styles.links}>
            {offer.store === 'appStore' ? (
              <Button
                title={TERMS_OF_USE}
                variant="link"
                accessibilityRole="link"
                onPress={() => void Linking.openURL(APPLE_TERMS_URL)}
              />
            ) : null}
            <Button
              title={PRIVACY_POLICY}
              variant="link"
              accessibilityRole="link"
              onPress={onOpenPrivacy}
            />
          </View>
          <RestoreButton
            busy={busy}
            restoring={restoring}
            onRestore={onRestore}
          />
        </View>
      )
    default: {
      const unreachable: never = offer
      return unreachable
    }
  }
}

function RestoreButton({
  busy,
  restoring,
  onRestore,
}: {
  busy: boolean
  restoring: boolean
  onRestore: () => void
}) {
  return (
    <Button
      testID={ACCOUNT_RESTORE_PURCHASES_TEST_ID}
      title={restoring ? RESTORING_PURCHASES : RESTORE_PURCHASES}
      variant="ghost"
      style={styles.start}
      accessibilityState={{ disabled: busy, busy: restoring }}
      disabled={busy}
      onPress={onRestore}
    />
  )
}

const styles = StyleSheet.create({
  start: { alignSelf: 'flex-start' },
  offer: { gap: theme.space(2) },
  links: { flexDirection: 'row', gap: theme.space(4) },
})
