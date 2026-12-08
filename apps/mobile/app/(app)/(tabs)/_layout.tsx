import { Tabs } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Image, Platform, StyleSheet, View } from 'react-native'
import coffeeBean from '../../../assets/tab-coffees.png'
import { SIGN_OUT } from '../../../src/auth/copy'
import {
  TAB_COFFEES,
  TAB_COFFEES_TEST_ID,
  TAB_ESPRESSO,
  TAB_ESPRESSO_TEST_ID,
} from '../../../src/coffees/copy'
import {
  TAB_EQUIPMENT,
  TAB_EQUIPMENT_TEST_ID,
} from '../../../src/equipment/copy'
import { useSignedIn } from '../../../src/home/signed-in'
import { Button } from '../../../src/ui/button'
import { Screen } from '../../../src/ui/screen'
import { Text } from '../../../src/ui/text'
import { theme } from '../../../src/ui/theme'
import {
  SIGN_OUT_TEST_ID,
  WELCOME_A11Y_LABEL,
  WELCOME_HEADING_ROLE,
  WELCOME_HEADING_TEST_ID,
  WELCOME_SCREEN_TEST_ID,
  welcomeMessage,
} from '../../../src/welcome'
import type { ComponentProps } from 'react'
import type { ColorValue } from 'react-native'

type SymbolName = ComponentProps<typeof SymbolView>['name']

function tabIcon(name: SymbolName) {
  return ({ color, size }: { color: ColorValue; size: number }) => (
    <SymbolView name={name} tintColor={color} size={size} />
  )
}

function coffeeBeanIcon({ color, size }: { color: ColorValue; size: number }) {
  return (
    <Image
      source={coffeeBean}
      style={{ width: size, height: size, tintColor: color }}
    />
  )
}

export default function TabsLayout() {
  const { name, onSignOut, signOutError, espresso, brewSaving } = useSignedIn()
  const saving = espresso.busy || brewSaving
  return (
    <Screen
      accessibilityLabel={WELCOME_A11Y_LABEL}
      collapsable={false}
      testID={WELCOME_SCREEN_TEST_ID}
    >
      {/* The app name, then the account. Sign Out stays left: in dev builds
          Expo's dev-tools button rests in the top-right corner and would
          take its taps. */}
      <View style={styles.top}>
        <Text
          accessibilityRole={WELCOME_HEADING_ROLE}
          testID={WELCOME_HEADING_TEST_ID}
          variant="heading"
        >
          {welcomeMessage()}
        </Text>
        <View style={styles.account}>
          <Text variant="muted" numberOfLines={1} style={styles.name}>
            {name}
          </Text>
          <Button
            testID={SIGN_OUT_TEST_ID}
            title={SIGN_OUT}
            variant="outline"
            size="sm"
            accessibilityState={{ disabled: saving }}
            disabled={saving}
            onPress={onSignOut}
          />
        </View>
      </View>
      {signOutError ? (
        <Text accessibilityRole="alert" variant="error" style={styles.inset}>
          {signOutError}
        </Text>
      ) : null}
      <Tabs
        screenOptions={{
          headerShown: false,
          sceneStyle: styles.scene,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.mutedForeground,
          tabBarStyle: styles.tabBar,
          tabBarLabelStyle: styles.tabLabel,
          tabBarItemStyle: styles.tabItem,
          tabBarHideOnKeyboard: Platform.OS === 'android',
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: TAB_ESPRESSO,
            tabBarButtonTestID: TAB_ESPRESSO_TEST_ID,
            tabBarIcon: tabIcon({
              ios: 'cup.and.saucer.fill',
              android: 'local_cafe',
            }),
          }}
        />
        <Tabs.Screen
          name="coffees"
          options={{
            title: TAB_COFFEES,
            tabBarButtonTestID: TAB_COFFEES_TEST_ID,
            tabBarIcon: coffeeBeanIcon,
          }}
        />
        <Tabs.Screen
          name="equipment"
          options={{
            title: TAB_EQUIPMENT,
            tabBarButtonTestID: TAB_EQUIPMENT_TEST_ID,
            tabBarIcon: tabIcon({
              ios: 'wrench.and.screwdriver.fill',
              android: 'handyman',
            }),
          }}
        />
      </Tabs>
    </Screen>
  )
}

const { colors, fontSize, space } = theme

const styles = StyleSheet.create({
  top: {
    gap: space(1),
    paddingHorizontal: space(4),
    paddingBottom: space(3),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
  },
  // Caps a long name, so Sign Out never reaches the right side.
  name: { flexShrink: 1, maxWidth: '50%' },
  inset: { paddingHorizontal: space(4), paddingTop: space(4) },
  scene: { paddingTop: space(4), backgroundColor: colors.background },
  tabBar: { backgroundColor: colors.card, borderTopColor: colors.border },
  tabLabel: { ...fontSize.xs, fontWeight: '500' },
  tabItem: { minHeight: 44 },
})
