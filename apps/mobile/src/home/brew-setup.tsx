import { AEROPRESS_DEVICE_TYPE } from '@coffee-companion/api/lib/aeropress'
import { COLD_BREW_DEVICE_TYPE } from '@coffee-companion/api/lib/cold-brew'
import { ESPRESSO_DEVICE_TYPE } from '@coffee-companion/api/lib/espresso'
import { FRENCH_PRESS_DEVICE_TYPE } from '@coffee-companion/api/lib/frenchpress'
import { POUR_OVER_DEVICE_TYPE } from '@coffee-companion/api/lib/pourover'
import {
  BREW_SETUP_HEADING,
  BREW_SETUP_INTRO,
  brewSetupSteps,
  firstMissingStep,
} from '@coffee-companion/brew-display'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import { METHOD_BREW_KINDS } from '../method-brew/copy'
import { Card } from '../ui/card'
import { ListRow } from '../ui/list-row'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import type { BrewSetupStep } from '@coffee-companion/brew-display'
import type { EspressoCatalog } from '../espresso/types'
import type { MethodBrewKind, MobileBrewMethod } from '../method-brew/copy'
import type { MethodBrewApi } from '../method-brew/types'

export const BREW_SETUP_TEST_ID = 'brew-setup'
export const BREW_SETUP_STEP_TEST_ID_PREFIX = 'brew-setup-'
export const SETUP_RETURN = 'brews'

const DEVICE_TYPE: Record<MobileBrewMethod, string> = {
  espresso: ESPRESSO_DEVICE_TYPE,
  pourover: POUR_OVER_DEVICE_TYPE,
  frenchpress: FRENCH_PRESS_DEVICE_TYPE,
  aeropress: AEROPRESS_DEVICE_TYPE,
  coldbrew: COLD_BREW_DEVICE_TYPE,
}

export function useBrewSetup(
  method: MobileBrewMethod,
  {
    userId,
    brewApi,
    espressoCatalog,
  }: {
    userId: string
    brewApi: Record<MethodBrewKind['id'], MethodBrewApi>
    espressoCatalog: EspressoCatalog | null
  },
) {
  const kind = METHOD_BREW_KINDS.find((each) => each.id === method)
  const catalog = useQuery({
    queryKey: [kind?.catalogKey, userId],
    queryFn: () => (kind ? brewApi[kind.id].catalog() : null),
    enabled: kind != null,
  })
  const loaded = kind ? catalog.data : espressoCatalog
  if (!loaded) return null
  const steps = brewSetupSteps(method, {
    coffee: loaded.coffees.length > 0,
    grinder: loaded.grinders.length > 0,
    device: loaded.devices.length > 0,
  })
  return firstMissingStep(steps) ? steps : null
}

export function openAddCoffee() {
  router.push({ pathname: '/coffees/new', params: { from: SETUP_RETURN } })
}

export function openSetupStep(step: BrewSetupStep, method: MobileBrewMethod) {
  if (step.id === 'coffee') {
    openAddCoffee()
  } else if (step.id === 'grinder') {
    router.push({
      pathname: '/equipment/[kind]/new',
      params: { kind: 'grinder', from: SETUP_RETURN },
    })
  } else {
    router.push({
      pathname: '/equipment/[kind]/new',
      params: { kind: 'device', type: DEVICE_TYPE[method], from: SETUP_RETURN },
    })
  }
}

export function BrewSetupChecklist({
  steps,
  method,
}: {
  steps: Array<BrewSetupStep>
  method: MobileBrewMethod
}) {
  const { fontScale } = useWindowDimensions()
  return (
    <Card testID={BREW_SETUP_TEST_ID}>
      <Text accessibilityRole="header" variant="heading">
        {BREW_SETUP_HEADING}
      </Text>
      <Text variant="muted">{BREW_SETUP_INTRO}</Text>
      <View>
        {steps.map((step, index) =>
          step.done ? (
            <View
              key={step.id}
              accessible
              accessibilityLabel={step.label}
              accessibilityState={{ checked: true }}
              testID={`${BREW_SETUP_STEP_TEST_ID_PREFIX}${step.id}`}
              style={[
                styles.row,
                styles.divider,
                index === steps.length - 1 && styles.last,
              ]}
            >
              <SymbolView
                name={{ ios: 'checkmark.circle.fill', android: 'check_circle' }}
                tintColor={colors.primary}
                size={20 * fontScale}
              />
              <Text style={[styles.label, styles.done]}>{step.label}</Text>
            </View>
          ) : (
            <ListRow
              key={step.id}
              accessibilityLabel={step.label}
              accessibilityState={{ checked: false }}
              testID={`${BREW_SETUP_STEP_TEST_ID_PREFIX}${step.id}`}
              onPress={() => openSetupStep(step, method)}
              style={[styles.row, index === steps.length - 1 && styles.last]}
            >
              <SymbolView
                name={{ ios: 'circle', android: 'radio_button_unchecked' }}
                tintColor={colors.mutedForeground}
                size={20 * fontScale}
              />
              <Text style={[styles.label, styles.todo]}>{step.label}</Text>
              <SymbolView
                name={{ ios: 'chevron.right', android: 'chevron_right' }}
                tintColor={colors.mutedForeground}
                size={16 * fontScale}
              />
            </ListRow>
          ),
        )}
      </View>
    </Card>
  )
}

const { colors, space } = theme

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    minHeight: 44,
  },
  divider: {
    paddingVertical: space(3),
    paddingHorizontal: space(1),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  last: { borderBottomWidth: 0 },
  label: { flex: 1 },
  todo: { fontWeight: '600' },
  done: { color: colors.mutedForeground },
})
