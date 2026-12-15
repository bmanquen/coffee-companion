import { screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { openTab, renderApp } from './test/render-app'
import { App } from './App'
import { ACCOUNT } from './account/copy'
import { APP_NAME, ERROR_SIGN_OUT_FAILED, SIGN_OUT } from './auth/copy'
import { COFFEES_HEADING, TAB_ESPRESSO } from './coffees/copy'
import { SHOT_LIST_TEST_ID } from './espresso/copy'
import { writeHostTreeArtifacts } from './test/host-tree'
import { theme } from './ui/theme'
import {
  SIGN_OUT_TEST_ID,
  WELCOME_A11Y_LABEL,
  WELCOME_HEADING_ROLE,
  WELCOME_HEADING_TEST_ID,
  WELCOME_SCREEN_TEST_ID,
} from './welcome'
import type { Auth } from './auth/use-auth'

const signedIn: Auth = {
  session: {
    user: {
      id: 'user-ada',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    },
  },
  loading: false,
  busy: false,
  error: null,
  mode: 'sign-in',
  showApple: true,
  setMode: () => {},
  signInGoogle: async () => {},
  signInApple: async () => {},
  signInE2E: async () => {},
  signInEmail: async () => {},
  signUpEmail: async () => {},
  emailSentTo: null,
  clearEmailSent: () => {},
  clearError: () => {},
  signOut: async () => {},
  refreshSession: async () => {},
}

function isLargeTitle(name: string) {
  const title = screen.getByRole(WELCOME_HEADING_ROLE, { name })
  return (
    StyleSheet.flatten(title.props.style).fontSize ===
    theme.fontSize['2xl'].fontSize
  )
}

describe('App welcome screen', () => {
  it('shows the app name as a heading when signed in', async () => {
    const view = await renderApp(<App auth={signedIn} />)

    const welcomeHost = screen.getByTestId(WELCOME_SCREEN_TEST_ID)
    expect(welcomeHost.props.collapsable).toBe(false)
    expect(welcomeHost.props.testID).toBe(WELCOME_SCREEN_TEST_ID)
    expect(screen.getByLabelText(WELCOME_A11Y_LABEL)).toBeTruthy()
    expect(screen.getByTestId(WELCOME_HEADING_TEST_ID)).toHaveTextContent(
      TAB_ESPRESSO,
    )
    expect(isLargeTitle(TAB_ESPRESSO)).toBe(true)
    expect(screen.queryByText(APP_NAME)).toBeNull()
    expect(screen.getByTestId(SHOT_LIST_TEST_ID)).toBeTruthy()

    await openTab('/coffees')
    expect(isLargeTitle(COFFEES_HEADING)).toBe(true)

    await openTab('/account')
    expect(isLargeTitle(ACCOUNT)).toBe(true)
    expect(screen.getByText('Ada Lovelace')).toBeTruthy()
    expect(screen.getByRole('button', { name: SIGN_OUT })).toBeTruthy()
    expect(screen.getByTestId(SIGN_OUT_TEST_ID)).toHaveTextContent(SIGN_OUT)

    writeHostTreeArtifacts(view)
  })

  it('shows a sign-out failure on Account', async () => {
    await renderApp(
      <App auth={{ ...signedIn, error: { title: ERROR_SIGN_OUT_FAILED } }} />,
    )
    await openTab('/account')

    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_SIGN_OUT_FAILED)
  })
})
