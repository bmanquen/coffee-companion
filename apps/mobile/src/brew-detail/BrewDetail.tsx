import {
  daysOffRoast,
  localDateFromCalendarDate,
} from '@coffee-companion/api/lib/calendar-date'
import {
  coffeeOptionLabel,
  formatBrewRatio,
  formatBrewSeconds,
} from '@coffee-companion/brew-display'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import {
  ActivityIndicator,
  BackHandler,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { apiErrorMessage, isNotFound } from '../api-error'
import { BREW_COFFEE_IDS_QUERY_KEY } from '../brew-filters/copy'
import { COFFEE_BREWS_QUERY_KEY } from '../coffees/CoffeeList'
import { SEALED_BREW } from '../coffees/copy'
import { DialedInToggle } from '../dialed-in/DialedInToggle'
import { BACK, TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { ESPRESSO_SHOTS_QUERY_KEY } from '../espresso/use-espresso-catalog'
import { METHOD_BREW_KINDS } from '../method-brew/copy'
import { BackButton, Button } from '../ui/button'
import { Card } from '../ui/card'
import { Text } from '../ui/text'
import { ACCESSIBILITY_FONT_SCALE, theme } from '../ui/theme'
import {
  BREW_DETAIL_BACK_TEST_ID,
  BREW_DETAIL_QUERY_KEY,
  BREW_DETAIL_TEST_ID,
  BREW_NOT_FOUND,
  ERROR_LOAD_BREW,
  LABEL_BREW_ENVIRONMENT,
  LABEL_DAYS_OFF_ROAST,
  LABEL_DEVICE,
  LABEL_DOSE,
  LABEL_GRIND,
  LABEL_GRINDER,
  LABEL_METHOD,
  LABEL_NOTES,
  LABEL_RATIO,
  LABEL_ROAST_DATE,
  LABEL_SHOT_TIME,
  LABEL_WATER,
  LABEL_WATER_TEMP,
  LABEL_YIELD,
  LOADING_BREW,
} from './copy'
import type { DialedInApi } from '../dialed-in/types'
import type { MobileBrewMethod } from '../method-brew/copy'
import type { BrewDetail as Brew, BrewDetailApi, BrewGear } from './types'

type Row = { label: string; value: string | null; brand?: string }

const MEDIUM_DATE: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
}

function gearRow(label: string, gear: BrewGear | null): Row {
  return gear
    ? { label, value: gear.name, brand: gear.brand }
    : { label, value: null }
}

function grams(value: string | null) {
  if (!value) return null
  const decimals = value.split('.')[1]?.length ?? 0
  const formatted = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: Math.min(decimals, 20),
  }).format(Number(value))
  return `${formatted}g`
}

function timeRow(brew: Brew): Row {
  const kind = METHOD_BREW_KINDS.find((each) => each.name === brew.method)
  if (!kind) {
    return {
      label: LABEL_SHOT_TIME,
      value: brew.time == null ? null : formatBrewSeconds(brew.time),
    }
  }
  return {
    label: kind.timeLabel,
    value: brew.time == null ? null : kind.formatTime(brew.time),
  }
}

function daysLabel(days: number | null) {
  if (days == null) return null
  return days === 1 ? '1 day' : `${days} days`
}

function detailRows(brew: Brew): Array<Row> {
  return [
    { label: LABEL_METHOD, value: brew.variant },
    gearRow(LABEL_GRINDER, brew.grinder),
    { label: LABEL_GRIND, value: brew.grindSetting },
    gearRow(LABEL_DEVICE, brew.brewingDevice),
    { label: LABEL_DOSE, value: grams(brew.dose) },
    {
      label: brew.method === 'Espresso' ? LABEL_YIELD : LABEL_WATER,
      value: grams(brew.output),
    },
    { label: LABEL_RATIO, value: formatBrewRatio(brew.dose, brew.output) },
    timeRow(brew),
    {
      label: LABEL_WATER_TEMP,
      value: brew.waterTemp == null ? null : `${brew.waterTemp}°C`,
    },
    { label: LABEL_BREW_ENVIRONMENT, value: brew.brewEnvironment },
    {
      label: LABEL_ROAST_DATE,
      value: brew.roastDate
        ? localDateFromCalendarDate(brew.roastDate).toLocaleDateString(
            undefined,
            MEDIUM_DATE,
          )
        : null,
    },
    {
      label: LABEL_DAYS_OFF_ROAST,
      value: daysLabel(daysOffRoast(brew.roastDate, brew.brewedOn)),
    },
  ]
}

function loggedAt(date: Date) {
  return `${date.toLocaleDateString(undefined, MEDIUM_DATE)} · ${date.toLocaleTimeString(
    [],
    {
      hour: 'numeric',
      minute: '2-digit',
    },
  )}`
}

export function BrewDetail({
  api,
  dialedIn,
  userId,
  method,
  id,
  onBack,
  active = true,
}: {
  api: BrewDetailApi
  dialedIn: DialedInApi
  userId: string
  method: MobileBrewMethod
  id: string
  onBack: () => void
  active?: boolean
}) {
  const queryClient = useQueryClient()
  const brew = useQuery({
    queryKey: [BREW_DETAIL_QUERY_KEY, userId, method, id],
    queryFn: async ({ signal }) => {
      try {
        return await api.get(method, id, signal)
      } catch (error) {
        if (!isNotFound(error)) throw error
        const list =
          METHOD_BREW_KINDS.find((kind) => kind.id === method)?.queryKey ??
          ESPRESSO_SHOTS_QUERY_KEY
        for (const key of [
          list,
          COFFEE_BREWS_QUERY_KEY,
          BREW_COFFEE_IDS_QUERY_KEY,
        ]) {
          void queryClient.invalidateQueries({ queryKey: [key, userId] })
        }
        return null
      }
    },
    staleTime: 0,
    gcTime: 0,
  })

  useEffect(() => {
    if (!active) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack()
      return true
    })
    return () => sub.remove()
  }, [onBack, active])

  return (
    <View style={styles.screen}>
      <View style={styles.actions}>
        <BackButton
          testID={BREW_DETAIL_BACK_TEST_ID}
          title={BACK}
          onPress={onBack}
        />
      </View>
      <ScrollView
        testID={BREW_DETAIL_TEST_ID}
        style={styles.screen}
        contentContainerStyle={styles.content}
      >
        {brew.data === null ? (
          <Card>
            <Text accessibilityRole="alert">{BREW_NOT_FOUND}</Text>
          </Card>
        ) : brew.isError ? (
          <View style={styles.error}>
            <Text accessibilityRole="alert" variant="error">
              {apiErrorMessage(brew.error, ERROR_LOAD_BREW)}
            </Text>
            <Button
              title={brew.isFetching ? TRYING_AGAIN : TRY_AGAIN}
              variant="outline"
              accessibilityState={{
                disabled: brew.isFetching,
                busy: brew.isFetching,
              }}
              disabled={brew.isFetching}
              onPress={() => void brew.refetch()}
            />
          </View>
        ) : null}
        {brew.data ? (
          <Loaded brew={brew.data} dialedIn={dialedIn} userId={userId} />
        ) : brew.data === null || brew.isError ? null : (
          <View accessibilityLabel={LOADING_BREW}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        )}
      </ScrollView>
    </View>
  )
}

function Loaded({
  brew,
  dialedIn,
  userId,
}: {
  brew: Brew
  dialedIn: DialedInApi
  userId: string
}) {
  const { fontScale } = useWindowDimensions()
  const stacked = fontScale >= ACCESSIBILITY_FONT_SCALE
  const rows = detailRows(brew).flatMap(({ value, ...row }) =>
    value ? [{ ...row, value }] : [],
  )
  return (
    <>
      <Card>
        <View>
          <Text accessibilityRole="header" variant="title">
            {brew.coffeeName}
          </Text>
          {brew.roasterName ? (
            <Text style={styles.roaster}>{brew.roasterName}</Text>
          ) : null}
        </View>
        <Text variant="muted">
          {brew.method} · {loggedAt(brew.createdAt)}
        </Text>
        <DialedInToggle
          api={dialedIn}
          userId={userId}
          brew={brew}
          coffeeName={coffeeOptionLabel({
            name: brew.coffeeName,
            roaster: { name: brew.roasterName },
          })}
        />
      </Card>
      {brew.sealed ? (
        <Card>
          <Text>{SEALED_BREW}</Text>
        </Card>
      ) : (
        <>
          {rows.length > 0 ? (
            <Card style={styles.rows}>
              {rows.map((row, index) => (
                <View
                  key={row.label}
                  accessible
                  accessibilityLabel={
                    row.brand
                      ? `${row.label}: ${row.value} (${row.brand})`
                      : `${row.label}: ${row.value}`
                  }
                  style={[
                    styles.row,
                    stacked && styles.stackedRow,
                    index > 0 && styles.divided,
                  ]}
                >
                  <Text variant="muted">{row.label}</Text>
                  <View style={[styles.value, stacked && styles.stackedValue]}>
                    <Text style={[styles.valueText, stacked && styles.left]}>
                      {row.value}
                    </Text>
                    {row.brand ? (
                      <Text variant="muted" style={!stacked && styles.right}>
                        {row.brand}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </Card>
          ) : null}
          {brew.notes ? (
            <Card
              accessible
              accessibilityLabel={`${LABEL_NOTES}: ${brew.notes}`}
            >
              <Text variant="muted">{LABEL_NOTES}</Text>
              <Text selectable>{brew.notes}</Text>
            </Card>
          ) : null}
        </>
      )}
    </>
  )
}

const { colors, fontSize, space } = theme

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%' },
  content: {
    gap: space(3),
    paddingHorizontal: space(4),
    paddingBottom: space(8),
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space(4),
    paddingBottom: space(3),
  },
  error: { alignItems: 'center', gap: space(2) },
  rows: { gap: 0, paddingVertical: space(1) },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: space(4),
    paddingVertical: space(3),
  },
  stackedRow: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: space(1),
  },
  divided: { borderTopWidth: 1, borderTopColor: colors.border },
  value: { flexShrink: 1, alignItems: 'flex-end' },
  stackedValue: { alignItems: 'flex-start' },
  valueText: {
    textAlign: 'right',
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  left: { textAlign: 'left' },
  right: { textAlign: 'right' },
  roaster: { ...fontSize.base, color: colors.mutedForeground },
})
