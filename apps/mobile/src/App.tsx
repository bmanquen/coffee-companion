import { useEffect, useMemo } from 'react'
import { StatusBar } from 'expo-status-bar'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import {
  createLiveAeroPressApi,
  createLiveCoffeesApi,
  createLiveColdBrewApi,
  createLiveEquipmentApi,
  createLiveEspressoApi,
  createLiveFrenchPressApi,
  createLivePourOverApi,
} from './api'
import { API_URL_DEV_TAG, apiBaseUrl } from './auth/config'
import { logApiBaseUrl } from './auth/log'
import { SignedInHome } from './auth/SignedInHome'
import { SignInScreen } from './auth/SignInScreen'
import { useAuth } from './auth/use-auth'
import { theme } from './ui/theme'
import { idleCoffeesApi } from './coffees/types'
import { idleEspressoApi } from './espresso/types'
import type { CoffeesApi } from './coffees/types'
import type { EquipmentApi } from './equipment/types'
import type { EspressoApi } from './espresso/types'
import type { MethodBrewApi } from './method-brew/types'
import type { Auth } from './auth/use-auth'

export function App({
  auth,
  espresso,
  coffees,
}: {
  auth?: Auth
  espresso?: EspressoApi
  coffees?: CoffeesApi
}) {
  return auth ? (
    <Shell
      auth={auth}
      espresso={espresso ?? idleEspressoApi}
      coffees={coffees ?? idleCoffeesApi}
    />
  ) : (
    <Live espresso={espresso} coffees={coffees} />
  )
}

function Live({
  espresso,
  coffees,
}: {
  espresso?: EspressoApi
  coffees?: CoffeesApi
}) {
  const auth = useAuth()
  const liveEspresso = useMemo(
    () => espresso ?? createLiveEspressoApi(),
    [espresso],
  )
  const liveCoffees = useMemo(
    () => coffees ?? createLiveCoffeesApi(),
    [coffees],
  )
  const livePourOver = useMemo(() => createLivePourOverApi(), [])
  const liveFrenchPress = useMemo(() => createLiveFrenchPressApi(), [])
  const liveAeroPress = useMemo(() => createLiveAeroPressApi(), [])
  const liveColdBrew = useMemo(() => createLiveColdBrewApi(), [])
  const liveEquipment = useMemo(() => createLiveEquipmentApi(), [])
  useEffect(() => {
    logApiBaseUrl(apiBaseUrl(), API_URL_DEV_TAG)
  }, [])
  return (
    <Shell
      auth={auth}
      espresso={liveEspresso}
      coffees={liveCoffees}
      pourOver={livePourOver}
      frenchPress={liveFrenchPress}
      aeroPress={liveAeroPress}
      coldBrew={liveColdBrew}
      equipment={liveEquipment}
    />
  )
}

function Shell({
  auth,
  espresso,
  coffees,
  pourOver,
  frenchPress,
  aeroPress,
  coldBrew,
  equipment,
}: {
  auth: Auth
  espresso: EspressoApi
  coffees: CoffeesApi
  pourOver?: MethodBrewApi
  frenchPress?: MethodBrewApi
  aeroPress?: MethodBrewApi
  coldBrew?: MethodBrewApi
  equipment?: EquipmentApi
}) {
  return (
    <>
      {auth.loading && !auth.session ? (
        <View style={styles.loading}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      ) : auth.session ? (
        <SignedInHome
          key={auth.session.user.id}
          userId={auth.session.user.id}
          name={auth.session.user.name}
          espresso={espresso}
          coffees={coffees}
          pourOver={pourOver}
          frenchPress={frenchPress}
          aeroPress={aeroPress}
          coldBrew={coldBrew}
          equipment={equipment}
          signOutError={auth.error?.title ?? null}
          onSignOut={() => {
            void auth.signOut()
          }}
        />
      ) : (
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
      )}
      <StatusBar style="auto" />
    </>
  )
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
  },
})
