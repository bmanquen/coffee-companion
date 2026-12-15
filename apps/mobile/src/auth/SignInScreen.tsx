import { useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { Field } from '../ui/fields'
import { Button } from '../ui/button'
import { Screen } from '../ui/screen'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  APP_NAME,
  CHECK_EMAIL_BACK,
  CHECK_EMAIL_BODY,
  CHECK_EMAIL_HEADING,
  EMAIL_LABEL,
  FORGOT_PASSWORD,
  HAS_ACCOUNT_ACTION,
  HAS_ACCOUNT_PROMPT,
  NAME_LABEL,
  NO_ACCOUNT_ACTION,
  NO_ACCOUNT_PROMPT,
  OR_WITH_EMAIL,
  PASSWORD_LABEL,
  SIGN_IN_HEADING,
  SIGN_IN_WITH_APPLE,
  SIGN_IN_WITH_EMAIL,
  SIGN_IN_WITH_GOOGLE,
  SIGN_UP_HEADING,
  SIGN_UP_WITH_APPLE,
  SIGN_UP_WITH_EMAIL,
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
export const SIGN_IN_EMAIL_SUBMIT_TEST_ID = 'sign-in-email-submit'
export const SIGN_IN_FORGOT_TEST_ID = 'sign-in-forgot-password'
export const CHECK_EMAIL_TEST_ID = 'sign-in-check-email'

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
  signUpOpen = false,
  emailSentTo = null,
  onEmailSignIn = () => {},
  onEmailSignUp = () => {},
  onForgotPassword = () => {},
  onBackFromEmail = () => {},
  onEdit = () => {},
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
  signUpOpen?: boolean
  emailSentTo?: string | null
  onEmailSignIn?: (email: string, password: string) => void
  onEmailSignUp?: (name: string, email: string, password: string) => void
  onForgotPassword?: () => void
  onBackFromEmail?: () => void
  onEdit?: () => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  if (emailSentTo) {
    return (
      <Screen
        accessibilityLabel={SIGN_IN_A11Y_LABEL}
        testID={CHECK_EMAIL_TEST_ID}
        style={[styles.container, styles.centered]}
      >
        <Text accessibilityRole="header" variant="heading">
          {CHECK_EMAIL_HEADING}
        </Text>
        <Text variant="muted" style={styles.center}>
          {CHECK_EMAIL_BODY(emailSentTo)}
        </Text>
        <Button
          title={CHECK_EMAIL_BACK}
          variant="outline"
          onPress={onBackFromEmail}
          style={styles.button}
        />
      </Screen>
    )
  }

  const signingUp = mode === 'sign-up'
  const emailSignUp = signingUp && signUpOpen
  const showEmail = !signingUp || signUpOpen
  const heading = signingUp ? SIGN_UP_HEADING : SIGN_IN_HEADING
  const google = signingUp ? SIGN_UP_WITH_GOOGLE : SIGN_IN_WITH_GOOGLE
  const apple = signingUp ? SIGN_UP_WITH_APPLE : SIGN_IN_WITH_APPLE

  return (
    <Screen
      accessibilityLabel={SIGN_IN_A11Y_LABEL}
      collapsable={false}
      testID={SIGN_IN_SCREEN_TEST_ID}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.fill}
      >
        <ScrollView
          contentContainerStyle={[styles.container, styles.centered]}
          keyboardShouldPersistTaps="handled"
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
          {showEmail ? (
            <View style={styles.email}>
              <Text variant="muted" style={styles.center}>
                {OR_WITH_EMAIL}
              </Text>
              {emailSignUp ? (
                <Field
                  label={NAME_LABEL}
                  value={name}
                  onChange={(value) => {
                    setName(value)
                    onEdit()
                  }}
                  autoComplete="name"
                  disabled={busy}
                />
              ) : null}
              <Field
                label={EMAIL_LABEL}
                value={email}
                onChange={(value) => {
                  setEmail(value)
                  onEdit()
                }}
                keyboardType="email-address"
                autoComplete="email"
                autoCapitalize="none"
                disabled={busy}
              />
              <Field
                label={PASSWORD_LABEL}
                value={password}
                onChange={(value) => {
                  setPassword(value)
                  onEdit()
                }}
                secureTextEntry
                autoComplete={emailSignUp ? 'new-password' : 'current-password'}
                autoCapitalize="none"
                disabled={busy}
              />
              <Button
                testID={SIGN_IN_EMAIL_SUBMIT_TEST_ID}
                title={emailSignUp ? SIGN_UP_WITH_EMAIL : SIGN_IN_WITH_EMAIL}
                disabled={busy}
                onPress={() =>
                  emailSignUp
                    ? onEmailSignUp(name, email, password)
                    : onEmailSignIn(email, password)
                }
              />
              {signingUp || !signUpOpen ? null : (
                <Button
                  testID={SIGN_IN_FORGOT_TEST_ID}
                  title={FORGOT_PASSWORD}
                  variant="link"
                  size="sm"
                  disabled={busy}
                  onPress={onForgotPassword}
                />
              )}
            </View>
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
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  container: {
    alignItems: 'center',
    paddingHorizontal: theme.space(6),
    paddingVertical: theme.space(8),
    gap: theme.space(3),
  },
  centered: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  email: {
    alignSelf: 'stretch',
    gap: theme.space(3),
    marginTop: theme.space(2),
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
