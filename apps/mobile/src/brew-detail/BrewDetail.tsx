import {
  daysOffRoast,
  localDateFromCalendarDate,
} from '@coffee-companion/api/lib/calendar-date'
import { formatBrewRatio } from '@coffee-companion/brew-display'
import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import {
  ActivityIndicator,
  BackHandler,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { apiErrorMessage } from '../api-error'
import { SEALED_BREW } from '../coffees/copy'
import { DialedInToggle } from '../dialed-in/DialedInToggle'
import { BACK, TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { METHOD_BREW_KINDS } from '../method-brew/copy'
import { BackButton, Button } from '../ui/button'
import { Card } from '../ui/card'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  BREW_DETAIL_BACK_TEST_ID,
  BREW_DETAIL_QUERY_KEY,
  BREW_DETAIL_TEST_ID,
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

type Row = { label: string; value: string | null }

function gearLabel(gear: BrewGear | null) {
  return gear ? `${gear.name} (${gear.brand})` : null
}

function grams(value: string | null) {
  return value ? `${value}g` : null
}

function timeRow(brew: Brew): Row {
  const kind = METHOD_BREW_KINDS.find((each) => each.name === brew.method)
  if (!kind) {
    return {
      label: LABEL_SHOT_TIME,
      value: brew.time == null ? null : `${brew.time}s`,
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
    { label: LABEL_GRINDER, value: gearLabel(brew.grinder) },
    { label: LABEL_GRIND, value: brew.grindSetting },
    { label: LABEL_DEVICE, value: gearLabel(brew.brewingDevice) },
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
        ? localDateFromCalendarDate(brew.roastDate).toLocaleDateString()
        : null,
    },
    {
      label: LABEL_DAYS_OFF_ROAST,
      value: daysLabel(daysOffRoast(brew.roastDate, brew.createdAt)),
    },
  ]
}

function loggedAt(date: Date) {
  return `${date.toLocaleDateString()} · ${date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })}`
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
  const brew = useQuery({
    queryKey: [BREW_DETAIL_QUERY_KEY, userId, method, id],
    queryFn: ({ signal }) => api.get(method, id, signal),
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
    <ScrollView
      testID={BREW_DETAIL_TEST_ID}
      style={styles.screen}
      contentContainerStyle={styles.content}
    >
      <View style={styles.actions}>
        <BackButton
          testID={BREW_DETAIL_BACK_TEST_ID}
          title={BACK}
          onPress={onBack}
        />
      </View>
      {brew.data ? (
        <Loaded
          brew={brew.data}
          dialedIn={dialedIn}
          userId={userId}
          refreshError={
            brew.isError ? apiErrorMessage(brew.error, ERROR_LOAD_BREW) : null
          }
        />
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
      ) : (
        <View accessibilityLabel={LOADING_BREW}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      )}
    </ScrollView>
  )
}

function Loaded({
  brew,
  dialedIn,
  userId,
  refreshError,
}: {
  brew: Brew
  dialedIn: DialedInApi
  userId: string
  refreshError: string | null
}) {
  const rows = detailRows(brew).flatMap(({ label, value }) =>
    value ? [{ label, value }] : [],
  )
  return (
    <>
      <Card>
        <Text accessibilityRole="header" variant="title">
          {brew.coffeeName}
        </Text>
        <Text variant="muted">
          {brew.method} · {loggedAt(brew.createdAt)}
        </Text>
        <DialedInToggle
          api={dialedIn}
          userId={userId}
          brew={brew}
          coffeeName={brew.coffeeName}
        />
      </Card>
      {refreshError ? (
        <Text accessibilityRole="alert" variant="error">
          {refreshError}
        </Text>
      ) : null}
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
                  accessibilityLabel={`${row.label}: ${row.value}`}
                  style={[styles.row, index > 0 && styles.divided]}
                >
                  <Text variant="muted">{row.label}</Text>
                  <Text style={styles.value}>{row.value}</Text>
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
              <Text>{brew.notes}</Text>
            </Card>
          ) : null}
        </>
      )}
    </>
  )
}

const { colors, space } = theme

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%' },
  content: {
    gap: space(3),
    paddingHorizontal: space(4),
    paddingBottom: space(8),
  },
  actions: { flexDirection: 'row', alignItems: 'center' },
  error: { alignItems: 'center', gap: space(2) },
  rows: { gap: 0, paddingVertical: space(1) },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: space(4),
    paddingVertical: space(3),
  },
  divided: { borderTopWidth: 1, borderTopColor: colors.border },
  value: { flexShrink: 1, textAlign: 'right', fontWeight: '500' },
})
