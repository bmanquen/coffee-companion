import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { StatusBar } from 'expo-status-bar'
import { Stack, useRouter } from 'expo-router'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import {
  createLiveAccountApi,
  createLiveAeroPressApi,
  createLiveBrewCoffeeIds,
  createLiveBrewDetailApi,
  createLiveCoffeesApi,
  createLiveColdBrewApi,
  createLiveDialedInApi,
  createLiveEquipmentApi,
  createLiveEspressoApi,
  createLiveFrenchPressApi,
  createLivePourOverApi,
} from './api'
import { API_URL_DEV_TAG, apiBaseUrl } from './auth/config'
import { logApiBaseUrl } from './auth/log'
import { useAuth } from './auth/use-auth'
import { theme } from './ui/theme'
import { idleAccountApi } from './account/types'
import { idleBrewCoffeeIdsApi } from './brew-filters/types'
import { idleBrewDetailApi } from './brew-detail/types'
import { idleCoffeesApi } from './coffees/types'
import { idleDialedInApi } from './dialed-in/types'
import { idleEquipmentApi } from './equipment/types'
import { idleEspressoApi } from './espresso/types'
import { idleMethodBrewApi } from './method-brew/types'
import type { AccountApi } from './account/types'
import type { CoffeesApi } from './coffees/types'
import type { BrewCoffeeIdsApi } from './brew-filters/types'
import type { BrewDetailApi } from './brew-detail/types'
import type { DialedInApi } from './dialed-in/types'
import type { EquipmentApi } from './equipment/types'
import type { EspressoApi } from './espresso/types'
import type { MethodBrewApi } from './method-brew/types'
import type { Auth } from './auth/use-auth'

export type Apis = {
  espresso: EspressoApi
  coffees: CoffeesApi
  pourOver: MethodBrewApi
  frenchPress: MethodBrewApi
  aeroPress: MethodBrewApi
  coldBrew: MethodBrewApi
  equipment: EquipmentApi
  dialedIn: DialedInApi
  brewCoffeeIds: BrewCoffeeIdsApi
  brews: BrewDetailApi
  account: AccountApi
}

const AppContext = createContext<{ auth: Auth; apis: Apis } | null>(null)

export function useApp() {
  const app = useContext(AppContext)
  if (!app) throw new Error('useApp must be used inside App')
  return app
}

export function App({ auth, ...apis }: { auth?: Auth } & Partial<Apis>) {
  return auth ? (
    <Shell
      auth={auth}
      apis={{
        espresso: apis.espresso ?? idleEspressoApi,
        coffees: apis.coffees ?? idleCoffeesApi,
        pourOver: apis.pourOver ?? idleMethodBrewApi,
        frenchPress: apis.frenchPress ?? idleMethodBrewApi,
        aeroPress: apis.aeroPress ?? idleMethodBrewApi,
        coldBrew: apis.coldBrew ?? idleMethodBrewApi,
        equipment: apis.equipment ?? idleEquipmentApi,
        dialedIn: apis.dialedIn ?? idleDialedInApi,
        brewCoffeeIds: apis.brewCoffeeIds ?? idleBrewCoffeeIdsApi,
        brews: apis.brews ?? idleBrewDetailApi,
        account: apis.account ?? idleAccountApi,
      }}
    />
  ) : (
    <Live espresso={apis.espresso} coffees={apis.coffees} />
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
  const liveDialedIn = useMemo(() => createLiveDialedInApi(), [])
  const liveBrewCoffeeIds = useMemo(() => createLiveBrewCoffeeIds(), [])
  const liveBrews = useMemo(() => createLiveBrewDetailApi(), [])
  const liveAccount = useMemo(() => createLiveAccountApi(), [])
  const apis = useMemo(
    () => ({
      espresso: liveEspresso,
      coffees: liveCoffees,
      pourOver: livePourOver,
      frenchPress: liveFrenchPress,
      aeroPress: liveAeroPress,
      coldBrew: liveColdBrew,
      equipment: liveEquipment,
      dialedIn: liveDialedIn,
      brewCoffeeIds: liveBrewCoffeeIds,
      brews: liveBrews,
      account: liveAccount,
    }),
    [
      liveEspresso,
      liveCoffees,
      livePourOver,
      liveFrenchPress,
      liveAeroPress,
      liveColdBrew,
      liveEquipment,
      liveDialedIn,
      liveBrewCoffeeIds,
      liveBrews,
      liveAccount,
    ],
  )
  useEffect(() => {
    logApiBaseUrl(apiBaseUrl(), API_URL_DEV_TAG)
  }, [])
  return <Shell auth={auth} apis={apis} />
}

function useHomeOnUserSwitch(userId: string | undefined) {
  const router = useRouter()
  const previous = useRef(userId)
  useEffect(() => {
    if (previous.current && userId && previous.current !== userId) {
      router.replace('/')
    }
    previous.current = userId
  }, [router, userId])
}

function Shell({ auth, apis }: { auth: Auth; apis: Apis }) {
  const signedIn = auth.session != null
  const [settled, setSettled] = useState(!auth.loading)
  if (!settled && !auth.loading) setSettled(true)
  useHomeOnUserSwitch(auth.session?.user.id)
  return (
    <AppContext.Provider value={{ auth, apis }}>
      {!settled && !signedIn ? (
        <View style={styles.loading}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      ) : (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: styles.screen,
          }}
        >
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="sign-in" />
          </Stack.Protected>
        </Stack>
      )}
      <StatusBar style="auto" />
    </AppContext.Provider>
  )
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
  },
  screen: { backgroundColor: theme.colors.background },
})
