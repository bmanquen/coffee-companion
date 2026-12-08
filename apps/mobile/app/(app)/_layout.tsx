import { Stack } from 'expo-router'
import { StyleSheet } from 'react-native'
import { useApp } from '../../src/App'
import { SignedInProvider } from '../../src/home/signed-in'
import { QueryProvider } from '../../src/query'
import { theme } from '../../src/ui/theme'

export const unstable_settings = { anchor: '(tabs)' }

export default function SignedInLayout() {
  const { auth, apis } = useApp()
  const user = auth.session?.user
  if (!user) return null
  return (
    <QueryProvider key={user.id}>
      <SignedInProvider
        userId={user.id}
        name={user.name}
        onSignOut={() => {
          void auth.signOut()
        }}
        signOutError={auth.error?.title ?? null}
        apis={apis}
      >
        <Stack
          screenOptions={{ headerShown: false, contentStyle: styles.screen }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="log-shot" />
          <Stack.Screen name="log-brew/[method]" />
          <Stack.Screen name="coffees/new" />
          <Stack.Screen name="coffees/[id]/index" />
          <Stack.Screen name="coffees/[id]/edit" />
          <Stack.Screen name="equipment/[kind]/new" />
          <Stack.Screen name="equipment/[kind]/[id]" />
        </Stack>
      </SignedInProvider>
    </QueryProvider>
  )
}

const styles = StyleSheet.create({
  screen: { paddingTop: 48, backgroundColor: theme.colors.background },
})
