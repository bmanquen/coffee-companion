import { gearLimitSentence, planLimits } from '@coffee-companion/api/lib/plan'
import { useQuery } from '@tanstack/react-query'
import { SymbolView } from 'expo-symbols'
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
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
const KINDS: Array<GearKind> = ['grinder', 'device']

type GearRow =
  { kind: 'grinder'; gear: Grinder } | { kind: 'device'; gear: BrewingDevice }

export type OpenGear = GearRow | { kind: GearKind; gear: null }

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
  kind,
  onKindChange,
  onOpen,
}: {
  api: EquipmentApi
  userId: string
  kind: GearKind
  onKindChange: (kind: GearKind) => void
  onOpen: (open: OpenGear) => void
}) {
  const { fontScale } = useWindowDimensions()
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
  const rows: Array<GearRow> = !equipment.data
    ? []
    : kind === 'grinder'
      ? equipment.data.grinders.map((gear) => ({ kind: 'grinder', gear }))
      : equipment.data.devices.map((gear) => ({ kind: 'device', gear }))
  const copy = GEAR[kind]
  const note = plan.data ? limitNote(plan.data, kind, rows.length) : null

  return (
    <FlatList
      testID={EQUIPMENT_LIST_TEST_ID}
      accessibilityLabel={EQUIPMENT_TITLE}
      style={styles.list}
      contentContainerStyle={styles.content}
      data={rows}
      keyExtractor={(row) => row.gear.id}
      ListHeaderComponent={
        <View style={styles.header}>
          <View accessibilityRole="tablist" style={styles.segments}>
            {KINDS.map((option) => {
              const selected = option === kind
              return (
                <Pressable
                  key={option}
                  testID={GEAR[option].tabTestId}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => onKindChange(option)}
                  style={({ pressed }) => [
                    styles.segment,
                    selected && styles.segmentSelected,
                    pressed && styles.segmentPressed,
                  ]}
                >
                  {({ pressed }) => (
                    <Text
                      variant="label"
                      style={[
                        styles.segmentLabel,
                        selected || pressed ? undefined : styles.segmentIdle,
                      ]}
                    >
                      {GEAR[option].heading}
                    </Text>
                  )}
                </Pressable>
              )
            })}
          </View>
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
          {note ? <Text variant="muted">{note}</Text> : null}
          {equipment.data && plan.data && !note ? (
            <Button
              testID={copy.addTestId}
              title={copy.add}
              icon={{ ios: 'plus', android: 'add' }}
              onPress={() => onOpen({ kind, gear: null })}
            />
          ) : null}
          {equipment.data && rows.length === 0 ? (
            <Text variant="muted">{copy.empty}</Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        equipment.isPending ? (
          <View accessibilityLabel={LOADING_EQUIPMENT}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : undefined
      }
      renderItem={({ item, index }) => {
        const last = index === rows.length - 1
        return (
          <View
            style={[
              styles.group,
              index === 0 && styles.groupFirst,
              last && styles.groupLast,
            ]}
          >
            <ListRow
              testID={`${GEAR_ROW_TEST_ID_PREFIX}${item.gear.id}`}
              accessibilityHint={GEAR[item.kind].edit}
              onPress={() => onOpen(item)}
              style={[styles.row, last && styles.rowLast]}
            >
              <View style={styles.rowText}>
                <Text style={styles.name}>{item.gear.name}</Text>
                <Text variant="muted">
                  {item.kind === 'device'
                    ? `${item.gear.brand} · ${item.gear.typeName}`
                    : item.gear.brand}
                </Text>
              </View>
              <SymbolView
                name={{ ios: 'chevron.right', android: 'chevron_right' }}
                tintColor={theme.colors.mutedForeground}
                size={16 * fontScale}
              />
            </ListRow>
          </View>
        )
      }}
    />
  )
}

const styles = StyleSheet.create({
  list: { flex: 1, width: '100%' },
  content: {
    paddingHorizontal: theme.space(4),
    paddingBottom: theme.space(8),
  },
  header: { gap: theme.space(3), paddingBottom: theme.space(3) },
  segments: {
    flexDirection: 'row',
    padding: theme.space(1),
    gap: theme.space(1),
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.muted,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    paddingVertical: theme.space(2),
    paddingHorizontal: theme.space(1),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.md,
  },
  segmentLabel: { textAlign: 'center' },
  segmentSelected: {
    backgroundColor: theme.colors.card,
    boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.1)',
  },
  segmentPressed: { backgroundColor: theme.colors.accent },
  segmentIdle: { color: theme.colors.mutedForeground },
  error: {
    alignItems: 'center',
    gap: theme.space(2),
  },
  group: {
    overflow: 'hidden',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  groupFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
  },
  groupLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: theme.radius.xl,
    borderBottomRightRadius: theme.radius.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space(3),
    paddingHorizontal: theme.space(4),
  },
  rowLast: { borderBottomWidth: 0 },
  rowText: { flex: 1, gap: theme.space(1) },
  name: { fontWeight: '600' },
})
