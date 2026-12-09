import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { ScrollView, StyleSheet } from 'react-native'
import { apiErrorMessage } from '../api-error'
import { SIGN_OUT } from '../auth/copy'
import { Button } from '../ui/button'
import { Card } from '../ui/card'
import { ErrorBanner } from '../ui/fields'
import { Screen } from '../ui/screen'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import { SIGN_OUT_TEST_ID } from '../welcome'
import {
  ERROR_RESTORE_ACCOUNT,
  RESTORE_ACCOUNT,
  RESTORE_HEADING,
  RESTORE_SCREEN_TEST_ID,
  RESTORE_SUBSCRIPTION_LINE,
  RESTORE_TEST_ID,
  RESTORING_ACCOUNT,
  restoreDeadlineLine,
} from './copy'
import type { AccountApi } from './types'

export function RestoreAccount({
  api,
  deletedAt,
  signOutError,
  onRestored,
  onSignOut,
}: {
  api: AccountApi
  deletedAt: Date
  signOutError: string | null
  onRestored: () => Promise<void>
  onSignOut: () => void
}) {
  const [restored, setRestored] = useState(false)
  const restore = useMutation({
    mutationFn: async () => {
      if (!restored) {
        try {
          await api.restore()
        } catch (restoreFailed) {
          await onRestored().catch(() => {
            throw restoreFailed
          })
          return
        }
        setRestored(true)
      }
      await onRestored()
    },
  })
  const restoring = restore.isPending
  return (
    <Screen collapsable={false} testID={RESTORE_SCREEN_TEST_ID}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" variant="title">
          {RESTORE_ACCOUNT}
        </Text>
        <Card>
          <Text accessibilityRole="header" variant="heading">
            {RESTORE_HEADING}
          </Text>
          <Text variant="muted">{restoreDeadlineLine(deletedAt)}</Text>
          <Text variant="muted">{RESTORE_SUBSCRIPTION_LINE}</Text>
          {restore.isError ? (
            <ErrorBanner
              message={apiErrorMessage(restore.error, ERROR_RESTORE_ACCOUNT)}
            />
          ) : null}
          <Button
            testID={RESTORE_TEST_ID}
            title={restoring ? RESTORING_ACCOUNT : RESTORE_ACCOUNT}
            loading={restoring}
            accessibilityState={{ disabled: restoring, busy: restoring }}
            disabled={restoring}
            onPress={() => restore.mutate()}
          />
        </Card>
        {signOutError ? (
          <Text accessibilityRole="alert" variant="error">
            {signOutError}
          </Text>
        ) : null}
        <Button
          testID={SIGN_OUT_TEST_ID}
          title={SIGN_OUT}
          variant="outline"
          accessibilityState={{ disabled: restoring }}
          disabled={restoring}
          onPress={onSignOut}
        />
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: { gap: theme.space(4), padding: theme.space(4) },
})
