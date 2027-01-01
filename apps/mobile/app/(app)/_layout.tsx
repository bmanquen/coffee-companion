import { Stack } from 'expo-router'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../../src/App'
import { RestoreAccount } from '../../src/account/RestoreAccount'
import { pendingDeletionSince } from '../../src/account/types'
import { SignedInProvider } from '../../src/home/signed-in'
import { QueryProvider } from '../../src/query'
import { pickerInitialDetent } from '../../src/ui/fields'
import { theme } from '../../src/ui/theme'

export const unstable_settings = { anchor: '(tabs)' }

export default function SignedInLayout() {
  const { auth, apis } = useApp()
  const { top } = useSafeAreaInsets()
  const { fontScale } = useWindowDimensions()
  const user = auth.session?.user
  if (!user) return null
  const signOut = () => {
    void auth.signOut()
  }
  const signOutError = auth.error?.title ?? null
  const deletedAt = pendingDeletionSince(user.deletedAt)
  if (deletedAt) {
    return (
      <QueryProvider key={user.id}>
        <View style={[styles.screen, { paddingTop: top }]}>
          <RestoreAccount
            api={apis.account}
            deletedAt={deletedAt}
            signOutError={signOutError}
            onRestored={auth.refreshSession}
            onSignOut={signOut}
          />
        </View>
      </QueryProvider>
    )
  }
  return (
    <QueryProvider key={user.id}>
      <SignedInProvider
        userId={user.id}
        name={user.name}
        email={user.email}
        onSignOut={signOut}
        signOutError={signOutError}
        apis={apis}
      >
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: [styles.screen, { paddingTop: top }],
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="log-shot" />
          <Stack.Screen name="log-brew/[method]" />
          <Stack.Screen name="brews/[method]/[id]" />
          <Stack.Screen name="coffees/new" />
          <Stack.Screen name="coffees/[id]/index" />
          <Stack.Screen name="coffees/[id]/edit" />
          <Stack.Screen name="equipment/index" />
          <Stack.Screen name="equipment/[kind]/new" />
          <Stack.Screen name="equipment/[kind]/[id]" />
          <Stack.Screen
            name="picker"
            options={{
              presentation: 'formSheet',
              sheetGrabberVisible: true,
              sheetAllowedDetents: [0.5, 1],
              sheetInitialDetentIndex: pickerInitialDetent(fontScale),
              sheetCornerRadius: theme.radius.xl,
              contentStyle: styles.sheet,
            }}
          />
        </Stack>
      </SignedInProvider>
    </QueryProvider>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  sheet: { flex: 1, backgroundColor: theme.colors.popover },
})
