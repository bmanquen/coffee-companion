import { planName } from '@coffee-companion/api/lib/plan'
import { SymbolView } from 'expo-symbols'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { apiErrorMessage } from '../api-error'
import { SIGN_OUT } from '../auth/copy'
import { EQUIPMENT_TITLE } from '../equipment/copy'
import { TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { Button } from '../ui/button'
import { Card } from '../ui/card'
import { ErrorBanner } from '../ui/fields'
import { ListRow } from '../ui/list-row'
import { TITLE_MAX_FONT_SCALE, Text } from '../ui/text'
import { theme } from '../ui/theme'
import { SIGN_OUT_TEST_ID } from '../welcome'
import {
  ACCOUNT,
  ACCOUNT_CANCEL_DELETE_TEST_ID,
  ACCOUNT_CONFIRM_DELETE_TEST_ID,
  ACCOUNT_DELETE_TEST_ID,
  ACCOUNT_EQUIPMENT_TEST_ID,
  ACCOUNT_PLAN_TEST_ID,
  ACCOUNT_SCREEN_TEST_ID,
  CANCEL,
  DELETE_ACCOUNT,
  DELETE_ACCOUNT_LINE,
  DELETING_ACCOUNT,
  EQUIPMENT_HINT,
  ERROR_DELETE_ACCOUNT,
  ERROR_LOAD_ACCOUNT,
  LOADING_ACCOUNT,
  PLAN,
  SUBSCRIPTION,
  deleteConfirmation,
  subscriptionLine,
} from './copy'
import { SubscriptionActions } from './SubscriptionActions'
import type { AccountApi } from './types'

const ACCOUNT_PLAN_QUERY_KEY = 'account-plan'
const PERSON_DELETE_QUERY_KEY = 'person-delete-configured'

export function AccountScreen({
  api,
  userId,
  name,
  email,
  saving,
  signOutError,
  onSignOut,
  onOpenEquipment,
}: {
  api: AccountApi
  userId: string
  name: string
  email: string
  saving: boolean
  signOutError: string | null
  onSignOut: () => void
  onOpenEquipment: () => void
}) {
  const { fontScale } = useWindowDimensions()
  const [confirming, setConfirming] = useState(false)
  const plan = useQuery({
    queryKey: [ACCOUNT_PLAN_QUERY_KEY, userId],
    queryFn: () => api.plan(),
  })
  const personDelete = useQuery({
    queryKey: [PERSON_DELETE_QUERY_KEY],
    queryFn: () => api.personDeleteConfigured(),
  })
  const remove = useMutation({
    mutationFn: () => api.remove(),
    onSuccess: onSignOut,
  })
  const deleting = remove.isPending
  const retrying = plan.isFetching

  return (
    <ScrollView
      testID={ACCOUNT_SCREEN_TEST_ID}
      accessibilityLabel={ACCOUNT}
      style={styles.fill}
      contentContainerStyle={styles.content}
    >
      <Text accessibilityRole="header" variant="title">
        {ACCOUNT}
      </Text>
      {signOutError ? (
        <Text accessibilityRole="alert" variant="error">
          {signOutError}
        </Text>
      ) : null}

      <Card>
        <Text variant="heading" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="muted" selectable>
          {email}
        </Text>
        {plan.data ? (
          <Text testID={ACCOUNT_PLAN_TEST_ID}>
            <Text variant="muted">{`${PLAN} `}</Text>
            <Text style={styles.strong}>{planName[plan.data.plan]}</Text>
          </Text>
        ) : null}
      </Card>

      <Card>
        <Text accessibilityRole="header" variant="heading">
          {SUBSCRIPTION}
        </Text>
        {plan.data ? (
          <>
            <Text variant="muted">{subscriptionLine(plan.data)}</Text>
            <SubscriptionActions
              api={api}
              userId={userId}
              plan={plan.data}
              onPlanChanged={() => void plan.refetch()}
            />
          </>
        ) : plan.isError ? (
          <View style={styles.retry}>
            <ErrorBanner message={ERROR_LOAD_ACCOUNT} />
            <Button
              title={retrying ? TRYING_AGAIN : TRY_AGAIN}
              variant="outline"
              accessibilityState={{ disabled: retrying, busy: retrying }}
              disabled={retrying}
              onPress={() => void plan.refetch()}
            />
          </View>
        ) : (
          <View accessibilityLabel={LOADING_ACCOUNT}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        )}
      </Card>

      <Card style={styles.linkCard}>
        <ListRow
          testID={ACCOUNT_EQUIPMENT_TEST_ID}
          accessibilityHint={EQUIPMENT_HINT}
          onPress={onOpenEquipment}
          style={styles.row}
        >
          <View style={styles.rowText}>
            <Text
              style={styles.strong}
              maxFontSizeMultiplier={TITLE_MAX_FONT_SCALE}
            >
              {EQUIPMENT_TITLE}
            </Text>
            <Text variant="muted">{EQUIPMENT_HINT}</Text>
          </View>
          <SymbolView
            name={{ ios: 'chevron.right', android: 'chevron_right' }}
            tintColor={theme.colors.mutedForeground}
            size={16 * fontScale}
          />
        </ListRow>
      </Card>

      <Button
        testID={SIGN_OUT_TEST_ID}
        title={SIGN_OUT}
        variant="destructiveOutline"
        accessibilityState={{ disabled: saving || deleting }}
        disabled={saving || deleting}
        onPress={onSignOut}
      />

      <Card>
        <Text accessibilityRole="header" variant="heading">
          {DELETE_ACCOUNT}
        </Text>
        {confirming && plan.data ? (
          <>
            <Text>
              {deleteConfirmation(
                plan.data,
                personDelete.data ?? false,
                new Date(),
              )}
            </Text>
            {remove.isError ? (
              <ErrorBanner
                message={apiErrorMessage(remove.error, ERROR_DELETE_ACCOUNT)}
              />
            ) : null}
            <View style={styles.actions}>
              <Button
                testID={ACCOUNT_CANCEL_DELETE_TEST_ID}
                title={CANCEL}
                variant="outline"
                accessibilityState={{ disabled: deleting }}
                disabled={deleting}
                onPress={() => {
                  remove.reset()
                  setConfirming(false)
                }}
              />
              <Button
                testID={ACCOUNT_CONFIRM_DELETE_TEST_ID}
                title={deleting ? DELETING_ACCOUNT : DELETE_ACCOUNT}
                variant="destructive"
                loading={deleting}
                accessibilityState={{
                  disabled: deleting || saving,
                  busy: deleting,
                }}
                disabled={deleting || saving}
                onPress={() => remove.mutate()}
              />
            </View>
          </>
        ) : (
          <>
            <Text variant="muted">{DELETE_ACCOUNT_LINE}</Text>
            <Button
              testID={ACCOUNT_DELETE_TEST_ID}
              title={DELETE_ACCOUNT}
              variant="destructiveOutline"
              style={styles.start}
              accessibilityState={{ disabled: saving || !plan.data }}
              disabled={saving || !plan.data}
              onPress={() => setConfirming(true)}
            />
          </>
        )}
      </Card>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    gap: theme.space(4),
    paddingHorizontal: theme.space(4),
    paddingBottom: theme.space(8),
  },
  strong: { fontWeight: '600' },
  retry: { alignItems: 'flex-start', gap: theme.space(2) },
  linkCard: { padding: 0, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space(3),
    paddingHorizontal: theme.space(4),
    paddingVertical: theme.space(4),
    borderBottomWidth: 0,
  },
  rowText: { flex: 1, gap: theme.space(1) },
  start: { alignSelf: 'flex-start' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space(2) },
})
