import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Button } from '../ui/button'
import { Screen } from '../ui/screen'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  APP_NAME,
  HAS_ACCOUNT_ACTION,
  HAS_ACCOUNT_PROMPT,
  NO_ACCOUNT_ACTION,
  NO_ACCOUNT_PROMPT,
  SIGN_IN_HEADING,
  SIGN_IN_WITH_APPLE,
  SIGN_IN_WITH_GOOGLE,
  SIGN_UP_HEADING,
  SIGN_UP_WITH_APPLE,
  SIGN_UP_WITH_GOOGLE,
} from './copy'
import { E2E_SIGN_IN, e2eSignInUser } from './e2e'
import type { AuthError, AuthMode } from './use-auth'

export const SIGN_IN_SCREEN_TEST_ID = 'sign-in-screen'
export const SIGN_IN_HEADING_TEST_ID = 'sign-in-heading'
export const SIGN_IN_ERROR_TEST_ID = 'sign-in-error'
export const SIGN_IN_NO_ACCOUNT_TEST_ID = 'sign-in-no-account'
export const SIGN_IN_GOOGLE_TEST_ID = 'sign-in-google'
export const SIGN_IN_APPLE_TEST_ID = 'sign-in-apple'
export const SIGN_IN_TOGGLE_TEST_ID = 'sign-in-toggle'
export const E2E_SIGN_IN_TEST_ID = 'e2e-sign-in'
export const SIGN_IN_A11Y_LABEL = 'Sign in'

export function SignInScreen({
  mode,
  error,
  busy,
  showApple,
  onGoogle,
  onApple,
  onToggleMode,
  onE2ESignIn,
  showE2ESignIn = Boolean(__DEV__ && e2eSignInUser()),
}: {
  mode: AuthMode
  error: AuthError | null
  busy: boolean
  showApple: boolean
  onGoogle: () => void
  onApple: () => void
  onToggleMode: () => void
  onE2ESignIn?: () => void
  showE2ESignIn?: boolean
}) {
  const signingUp = mode === 'sign-up'
  const heading = signingUp ? SIGN_UP_HEADING : SIGN_IN_HEADING
  const google = signingUp ? SIGN_UP_WITH_GOOGLE : SIGN_IN_WITH_GOOGLE
  const apple = signingUp ? SIGN_UP_WITH_APPLE : SIGN_IN_WITH_APPLE

  return (
    <Screen
      accessibilityLabel={SIGN_IN_A11Y_LABEL}
      collapsable={false}
      testID={SIGN_IN_SCREEN_TEST_ID}
      style={styles.container}
    >
      <Text accessibilityRole="header" variant="title">
        {APP_NAME}
      </Text>
      <Text
        accessibilityRole="header"
        testID={SIGN_IN_HEADING_TEST_ID}
        variant="heading"
        style={styles.heading}
      >
        {heading}
      </Text>
      <Button
        testID={SIGN_IN_GOOGLE_TEST_ID}
        title={google}
        disabled={busy}
        onPress={onGoogle}
        style={styles.button}
      />
      {showApple ? (
        <Button
          testID={SIGN_IN_APPLE_TEST_ID}
          title={apple}
          variant="outline"
          disabled={busy}
          onPress={onApple}
          style={styles.button}
        />
      ) : null}
      <View style={styles.switchRow} testID={SIGN_IN_NO_ACCOUNT_TEST_ID}>
        <Text variant="muted">
          {signingUp ? HAS_ACCOUNT_PROMPT : NO_ACCOUNT_PROMPT}{' '}
        </Text>
        <Button
          testID={SIGN_IN_TOGGLE_TEST_ID}
          title={signingUp ? HAS_ACCOUNT_ACTION : NO_ACCOUNT_ACTION}
          variant="link"
          size="sm"
          disabled={busy}
          onPress={onToggleMode}
        />
      </View>
      {showE2ESignIn && onE2ESignIn ? (
        <Button
          testID={E2E_SIGN_IN_TEST_ID}
          title={E2E_SIGN_IN}
          variant="secondary"
          disabled={busy}
          onPress={onE2ESignIn}
          style={styles.button}
        />
      ) : null}
      {error ? (
        <View
          accessible
          accessibilityRole="alert"
          testID={SIGN_IN_ERROR_TEST_ID}
          style={styles.errorBlock}
        >
          <Text variant="error" style={styles.errorTitle}>
            {error.title}
          </Text>
          {error.body ? (
            <Text variant="error" style={styles.center}>
              {error.body}
            </Text>
          ) : null}
        </View>
      ) : null}
      {busy ? <ActivityIndicator color={theme.colors.primary} /> : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.space(6),
    gap: theme.space(3),
  },
  heading: {
    marginBottom: theme.space(2),
  },
  button: {
    minWidth: 240,
  },
  switchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: theme.space(2),
  },
  errorBlock: {
    marginTop: theme.space(2),
    gap: theme.space(1),
  },
  errorTitle: {
    textAlign: 'center',
    fontWeight: '600',
  },
  center: {
    textAlign: 'center',
  },
})
