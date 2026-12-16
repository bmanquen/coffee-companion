import { useEffect, useState } from 'react'
import { Linking } from 'react-native'
import { useApp } from '../src/App'
import { passwordSignUpOpen } from '../src/api'
import { apiBaseUrl } from '../src/auth/config'
import { SignInScreen } from '../src/auth/SignInScreen'

export default function SignIn() {
  const { auth } = useApp()
  const [signUpOpen, setSignUpOpen] = useState(false)

  useEffect(() => {
    let live = true
    passwordSignUpOpen().then(
      (open) => {
        if (live) setSignUpOpen(open)
      },
      () => {},
    )
    return () => {
      live = false
    }
  }, [])

  return (
    <SignInScreen
      mode={auth.mode}
      error={auth.error}
      busy={auth.busy || auth.loading}
      showApple={auth.showApple}
      signUpOpen={signUpOpen}
      emailSentTo={auth.emailSentTo}
      onGoogle={() => {
        void auth.signInGoogle()
      }}
      onApple={() => {
        void auth.signInApple()
      }}
      onEmailSignIn={(email, password) => {
        void auth.signInEmail(email, password)
      }}
      onEmailSignUp={(name, email, password) => {
        void auth.signUpEmail(name, email, password)
      }}
      onForgotPassword={() => {
        void Linking.openURL(`${apiBaseUrl()}/forgot-password`)
      }}
      onBackFromEmail={() => {
        auth.clearEmailSent()
        auth.setMode('sign-in')
      }}
      onEdit={auth.clearError}
      onToggleMode={() =>
        auth.setMode(auth.mode === 'sign-in' ? 'sign-up' : 'sign-in')
      }
      onE2ESignIn={() => {
        void auth.signInE2E()
      }}
    />
  )
}
