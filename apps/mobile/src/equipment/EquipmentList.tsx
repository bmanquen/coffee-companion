import { gearLimitSentence, planLimits } from '@coffee-companion/api/lib/plan'
import { useQuery } from '@tanstack/react-query'
import { ActivityIndicator, SectionList, StyleSheet, View } from 'react-native'
import { apiErrorMessage } from '../api-error'
import { TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { Button } from '../ui/button'
import { ListRow } from '../ui/list-row'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  EQUIPMENT_LIST_TEST_ID,
  EQUIPMENT_TITLE,
  ERROR_LOAD_EQUIPMENT,
  ERROR_LOAD_PLAN,
  GEAR,
  GEAR_ROW_TEST_ID_PREFIX,
  LOADING_EQUIPMENT,
} from './copy'
import type { PlanId } from '@coffee-companion/api/lib/plan'
import type { BrewingDevice, EquipmentApi, GearKind, Grinder } from './types'

export const EQUIPMENT_QUERY_KEY = 'equipment'
const PLAN_QUERY_KEY = 'plan'

type GearRow =
  { kind: 'grinder'; gear: Grinder } | { kind: 'device'; gear: BrewingDevice }

export type OpenGear = GearRow | { kind: GearKind; gear: null }

type Section = { kind: GearKind; data: Array<GearRow> }

function limitNote(plan: PlanId, kind: GearKind, owned: number) {
  const { resource } = GEAR[kind]
  const limit = planLimits[plan][resource]
  return limit !== null && owned >= limit
    ? gearLimitSentence(plan, resource)
    : null
}

export function EquipmentList({
  api,
  userId,
  onOpen,
}: {
  api: EquipmentApi
  userId: string
  onOpen: (open: OpenGear) => void
}) {
  const equipment = useQuery({
    queryKey: [EQUIPMENT_QUERY_KEY, userId],
    queryFn: () => api.list(),
  })
  const plan = useQuery({
    queryKey: [PLAN_QUERY_KEY, userId],
    queryFn: () => api.plan(),
  })
  const retrying = equipment.isFetching
  const retryingPlan = plan.isFetching
  const sections: Array<Section> = equipment.data
    ? [
        {
          kind: 'grinder',
          data: equipment.data.grinders.map((gear) => ({
            kind: 'grinder',
            gear,
          })),
        },
        {
          kind: 'device',
          data: equipment.data.devices.map((gear) => ({
            kind: 'device',
            gear,
          })),
        },
      ]
    : []

  return (
    <SectionList
      testID={EQUIPMENT_LIST_TEST_ID}
      accessibilityLabel={EQUIPMENT_TITLE}
      style={styles.list}
      contentContainerStyle={styles.content}
      sections={sections}
      keyExtractor={(row) => row.gear.id}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <>
          {equipment.isError ? (
            <View style={styles.error}>
              <Text accessibilityRole="alert" variant="error">
                {apiErrorMessage(equipment.error, ERROR_LOAD_EQUIPMENT)}
              </Text>
              <Button
                title={retrying ? TRYING_AGAIN : TRY_AGAIN}
                variant="outline"
                accessibilityState={{ disabled: retrying, busy: retrying }}
                disabled={retrying}
                onPress={() => void equipment.refetch()}
              />
            </View>
          ) : null}
          {plan.isError ? (
            <View style={styles.error}>
              <Text accessibilityRole="alert" variant="error">
                {ERROR_LOAD_PLAN}
              </Text>
              <Button
                title={retryingPlan ? TRYING_AGAIN : TRY_AGAIN}
                variant="outline"
                accessibilityState={{
                  disabled: retryingPlan,
                  busy: retryingPlan,
                }}
                disabled={retryingPlan}
                onPress={() => void plan.refetch()}
              />
            </View>
          ) : null}
        </>
      }
      ListEmptyComponent={
        equipment.isPending ? (
          <View accessibilityLabel={LOADING_EQUIPMENT}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : undefined
      }
      renderSectionHeader={({ section }) => {
        const copy = GEAR[section.kind]
        const note = plan.data
          ? limitNote(plan.data, section.kind, section.data.length)
          : null
        return (
          <View
            style={[
              styles.sectionHeader,
              section === sections[0] && styles.firstSectionHeader,
            ]}
          >
            <View style={styles.titleRow}>
              <Text accessibilityRole="header" variant="heading">
                {copy.heading}
              </Text>
              {!plan.data || note ? null : (
                <Button
                  testID={copy.addTestId}
                  title={copy.add}
                  size="sm"
                  onPress={() => onOpen({ kind: section.kind, gear: null })}
                />
              )}
            </View>
            {note ? <Text variant="muted">{note}</Text> : null}
            {section.data.length === 0 ? (
              <Text variant="muted">{copy.empty}</Text>
            ) : null}
          </View>
        )
      }}
      renderItem={({ item }) => (
        <ListRow
          testID={`${GEAR_ROW_TEST_ID_PREFIX}${item.gear.id}`}
          accessibilityHint={GEAR[item.kind].edit}
          onPress={() => onOpen(item)}
        >
          <Text
            style={styles.name}
          >{`${item.gear.brand} ${item.gear.name}`}</Text>
          {item.kind === 'device' ? (
            <Text variant="muted">{item.gear.typeName}</Text>
          ) : null}
        </ListRow>
      )}
    />
  )
}

const styles = StyleSheet.create({
  list: { flex: 1, width: '100%' },
  content: {
    paddingHorizontal: theme.space(4),
    paddingBottom: theme.space(8),
  },
  sectionHeader: {
    gap: theme.space(2),
    paddingTop: theme.space(4),
    paddingBottom: theme.space(1),
  },
  firstSectionHeader: { paddingTop: 0 },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.space(3),
  },
  error: {
    alignItems: 'center',
    gap: theme.space(2),
    paddingBottom: theme.space(4),
  },
  name: { fontWeight: '600' },
})
