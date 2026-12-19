export const APP_NAME = 'Coffee Companion'

export const SIGN_IN_HEADING = 'Sign in'
export const SIGN_UP_HEADING = 'Sign up'

export const SIGN_IN_WITH_GOOGLE = 'Sign in with Google'
export const SIGN_UP_WITH_GOOGLE = 'Sign up with Google'
export const SIGN_IN_WITH_APPLE = 'Sign in with Apple'
export const SIGN_UP_WITH_APPLE = 'Sign up with Apple'
export const SIGN_OUT = 'Sign Out'

export const NO_ACCOUNT_PROMPT = "Don't have an account?"
export const NO_ACCOUNT_ACTION = 'Sign up'
export const HAS_ACCOUNT_PROMPT = 'Already have an account?'
export const HAS_ACCOUNT_ACTION = 'Sign in'

export const NO_ACCOUNT_LINE = `${NO_ACCOUNT_PROMPT} ${NO_ACCOUNT_ACTION}`
export const HAS_ACCOUNT_LINE = `${HAS_ACCOUNT_PROMPT} ${HAS_ACCOUNT_ACTION}`

export const ERROR_SIGN_IN_FAILED = "We couldn't sign you in. Try again."
export const ERROR_SIGN_OUT_FAILED =
  "We couldn't sign you out on this device. Try again."
export const ERROR_SIGN_IN_CONFLICT_TITLE = "Couldn't sign you in"
export const ERROR_SIGN_IN_CONFLICT_BODY =
  "Try signing in with the method you used when you created your account. If you're still stuck, contact support."
export const ERROR_SIGN_IN_UNAVAILABLE =
  "Sign-in isn't available right now. Try again later."
export const ERROR_SESSION_ENDED =
  'Your sign-in ended. Sign in again to see your coffee.'
export const ERROR_SESSION_NOT_KEPT =
  "This phone didn't keep your sign-in. Sign in again to see your coffee."
export const ERROR_PLAY_SERVICES =
  'To sign in with Google, this phone needs Google Play services.'

export const EMAIL_LABEL = 'Email'
export const PASSWORD_LABEL = 'Password'
export const NAME_LABEL = 'Name'
export const OR_WITH_EMAIL = 'or with email'
export const SIGN_IN_WITH_EMAIL = 'Sign in with email'
export const SIGN_UP_WITH_EMAIL = 'Sign up with email'
export const FORGOT_PASSWORD = 'Forgot password?'
export const CHECK_EMAIL_HEADING = 'Check your email'
export const CHECK_EMAIL_BODY = (email: string) =>
  `We sent a link to ${email}. Open it to verify your email, then come back and sign in.`
export const CHECK_EMAIL_BACK = 'Back to sign in'
export const ERROR_WRONG_PASSWORD = "That email and password don't match."
export const ERROR_PASSWORD_TOO_SHORT =
  'Use a password of at least 8 characters.'
export const ERROR_INVALID_EMAIL = 'Enter a valid email address.'
export const ERROR_PASSWORD_TOO_LONG =
  'Use a password of at most 128 characters.'
export const ERROR_PASSWORD_SIGN_UP_CLOSED =
  'Creating an account with a password is not open yet. Sign up with Google or Apple instead.'
