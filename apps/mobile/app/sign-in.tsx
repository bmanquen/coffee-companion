import { useApp } from '../src/App'
import { SignInScreen } from '../src/auth/SignInScreen'

export default function SignIn() {
  const { auth } = useApp()
  return (
    <SignInScreen
      mode={auth.mode}
      error={auth.error}
      busy={auth.busy}
      showApple={auth.showApple}
      onGoogle={() => {
        void auth.signInGoogle()
      }}
      onApple={() => {
        void auth.signInApple()
      }}
      onToggleMode={() =>
        auth.setMode(auth.mode === 'sign-in' ? 'sign-up' : 'sign-in')
      }
      onE2ESignIn={() => {
        void auth.signInE2E()
      }}
    />
  )
}
