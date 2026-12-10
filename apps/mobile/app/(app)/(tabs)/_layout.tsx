import { NativeTabs } from 'expo-router/native-tabs'
import { StyleSheet } from 'react-native'
import coffeeBean from '../../../assets/tab-coffees.png'
import { TAB_ACCOUNT, TAB_ACCOUNT_TEST_ID } from '../../../src/account/copy'
import {
  TAB_COFFEES,
  TAB_COFFEES_TEST_ID,
  TAB_ESPRESSO,
  TAB_ESPRESSO_TEST_ID,
} from '../../../src/coffees/copy'
import { Screen } from '../../../src/ui/screen'
import { theme } from '../../../src/ui/theme'
import {
  WELCOME_A11Y_LABEL,
  WELCOME_SCREEN_TEST_ID,
} from '../../../src/welcome'

export default function TabsLayout() {
  return (
    <Screen
      accessibilityLabel={WELCOME_A11Y_LABEL}
      collapsable={false}
      testID={WELCOME_SCREEN_TEST_ID}
    >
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
          name="account"
          testID={TAB_ACCOUNT_TEST_ID}
          contentStyle={styles.scene}
        >
          <NativeTabs.Trigger.Label>{TAB_ACCOUNT}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf="person.crop.circle"
            md="account_circle"
          />
        </NativeTabs.Trigger>
      </NativeTabs>
    </Screen>
  )
}

const { colors, fontSize, space } = theme

const styles = StyleSheet.create({
  scene: { paddingTop: space(4), backgroundColor: colors.background },
})
