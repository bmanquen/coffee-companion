import { NativeTabs } from 'expo-router/native-tabs'
import { StyleSheet, View } from 'react-native'
import coffeeBean from '../../../assets/tab-coffees.png'
import { SIGN_OUT } from '../../../src/auth/copy'
import {
  TAB_COFFEES,
  TAB_COFFEES_TEST_ID,
  TAB_ESPRESSO,
  TAB_ESPRESSO_TEST_ID,
} from '../../../src/coffees/copy'
import {
  TAB_DIALED_IN,
  TAB_DIALED_IN_TEST_ID,
} from '../../../src/dialed-in/copy'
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
      <NativeTabs
        tintColor={colors.primary}
        iconColor={{
          default: colors.mutedForeground,
          selected: colors.primary,
        }}
        labelStyle={{
          default: {
            fontSize: fontSize.xs.fontSize,
            fontWeight: '500',
            color: colors.mutedForeground,
          },
          selected: {
            fontSize: fontSize.xs.fontSize,
            fontWeight: '500',
            color: colors.primary,
          },
        }}
        backgroundColor={colors.card}
        indicatorColor={colors.accent}
      >
        <NativeTabs.Trigger
          name="index"
          testID={TAB_ESPRESSO_TEST_ID}
          contentStyle={styles.scene}
        >
          <NativeTabs.Trigger.Label>{TAB_ESPRESSO}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="cup.and.saucer.fill" md="local_cafe" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger
          name="coffees"
          testID={TAB_COFFEES_TEST_ID}
          contentStyle={styles.scene}
        >
          <NativeTabs.Trigger.Label>{TAB_COFFEES}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={coffeeBean} renderingMode="template" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger
          name="dialed-in"
          testID={TAB_DIALED_IN_TEST_ID}
          contentStyle={styles.scene}
        >
          <NativeTabs.Trigger.Label>{TAB_DIALED_IN}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="scope" md="my_location" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger
          name="equipment"
          testID={TAB_EQUIPMENT_TEST_ID}
          contentStyle={styles.scene}
        >
          <NativeTabs.Trigger.Label>{TAB_EQUIPMENT}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf="wrench.and.screwdriver.fill"
            md="handyman"
          />
        </NativeTabs.Trigger>
      </NativeTabs>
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
})
