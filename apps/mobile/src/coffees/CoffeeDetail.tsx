import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  StyleSheet,
  View,
} from 'react-native'
import { apiErrorMessage } from '../api-error'
import { TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { BackButton, Button } from '../ui/button'
import { Card } from '../ui/card'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import { DialedInToggle } from '../dialed-in/DialedInToggle'
import { OpenBrew } from '../brew-detail/OpenBrew'
import { COFFEE_BREWS_QUERY_KEY } from './CoffeeList'
import { brewSummary } from './brews'
import {
  BACK_TO_COFFEES,
  BREWS_HEADING,
  BREW_ROW_TEST_ID_PREFIX,
  BREW_SUMMARY_TEST_ID,
  COFFEE_DETAIL_BACK_TEST_ID,
  COFFEE_DETAIL_TEST_ID,
  COFFEE_NOTES_MEASURE_TEST_ID,
  COFFEE_NOTES_TEST_ID,
  DIALED_IN,
  EDIT_COFFEE,
  EDIT_COFFEE_TEST_ID,
  EMPTY_BREWS,
  ERROR_LOAD_BREWS,
  LABEL_NOTES,
  LABEL_ORIGINS,
  LABEL_ROASTER,
  LABEL_ROAST_LEVEL,
  LABEL_VARIETIES,
  LOADING_BREWS,
  SHOW_MORE,
} from './copy'
import type { DialedInApi } from '../dialed-in/types'
import type { BrewRow, CoffeeRow, CoffeesApi } from './types'

const NOTES_LINES = 4

function Notes({ notes }: { notes: string | null }) {
  const [lines, setLines] = useState(0)
  const [expanded, setExpanded] = useState(false)
  if (!notes) return null
  return (
    <View style={styles.field}>
      <Text variant="muted">{LABEL_NOTES}</Text>
      <View>
        <Text
          testID={COFFEE_NOTES_MEASURE_TEST_ID}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onTextLayout={(event) => setLines(event.nativeEvent.lines.length)}
          style={styles.measure}
        >
          {notes}
        </Text>
        <Text
          testID={COFFEE_NOTES_TEST_ID}
          selectable={expanded || (lines > 0 && lines <= NOTES_LINES)}
          numberOfLines={expanded ? undefined : NOTES_LINES}
        >
          {notes}
        </Text>
      </View>
      {!expanded && lines > NOTES_LINES ? (
        <Button
          title={SHOW_MORE}
          variant="link"
          size="sm"
          style={styles.showMore}
          onPress={() => setExpanded(true)}
        />
      ) : null}
    </View>
  )
}

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <View style={styles.field}>
      <Text variant="muted">{label}</Text>
      <Text>{value}</Text>
    </View>
  )
}

export function CoffeeDetail({
  api,
  userId,
  coffee,
  onBack,
  active = true,
  onEdit,
  onOpenBrew,
  dialedIn,
}: {
  api: CoffeesApi
  dialedIn: DialedInApi
  userId: string
  coffee: CoffeeRow
  onBack: () => void
  active?: boolean
  onEdit: () => void
  onOpenBrew: (brew: BrewRow) => void
}) {
  const queryClient = useQueryClient()
  const brews = useQuery({
    queryKey: [COFFEE_BREWS_QUERY_KEY, userId, coffee.id],
    // Reading signal lets closing the Coffee cancel the read, so reopening
    // it starts a new one rather than joining one begun before a save.
    queryFn: ({ signal }) => api.listBrews(coffee.id, signal),
    // A Brew logged on another tab must show the next time this opens.
    staleTime: 0,
  })
  const retrying = brews.isFetching
  const { refetch } = brews
  const wasActive = useRef(active)
  useEffect(() => {
    if (active && !wasActive.current) {
      void queryClient
        .cancelQueries({
          queryKey: [COFFEE_BREWS_QUERY_KEY, userId, coffee.id],
        })
        .then(() => refetch())
    }
    wasActive.current = active
  }, [active, refetch, queryClient, userId, coffee.id])

  useEffect(() => {
    if (!active) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack()
      return true
    })
    return () => sub.remove()
  }, [onBack, active])

  const origins = coffee.origins
    .map((o) =>
      [o.country?.name, o.region?.name, o.process?.name]
        .filter(Boolean)
        .join(', '),
    )
    .filter(Boolean)
    .join('\n')

  return (
    <View style={styles.list}>
      <View style={styles.actions}>
        <BackButton
          testID={COFFEE_DETAIL_BACK_TEST_ID}
          title={BACK_TO_COFFEES}
          onPress={onBack}
        />
        <Button
          testID={EDIT_COFFEE_TEST_ID}
          title={EDIT_COFFEE}
          variant="outline"
          size="sm"
          onPress={onEdit}
        />
      </View>
      <FlatList
        testID={COFFEE_DETAIL_TEST_ID}
        accessibilityLabel={coffee.name}
        style={styles.list}
        contentContainerStyle={styles.content}
        data={brews.data ?? []}
        keyExtractor={(brew) => `${brew.method}:${brew.id}`}
        ListHeaderComponent={
          <View style={styles.header}>
            <Card>
              <Text accessibilityRole="header" variant="title">
                {coffee.name}
              </Text>
              <Field
                label={LABEL_ROASTER}
                value={coffee.roaster?.name ?? null}
              />
              <Field
                label={LABEL_ROAST_LEVEL}
                value={coffee.roastLevel?.name ?? null}
              />
              <Field label={LABEL_ORIGINS} value={origins} />
              <Field
                label={LABEL_VARIETIES}
                value={coffee.varieties
                  .flatMap((v) => (v ? [v.name] : []))
                  .join(', ')}
              />
              <Notes notes={coffee.notes} />
              {coffee.isDialedIn ? (
                <Text style={styles.dialedIn}>{DIALED_IN}</Text>
              ) : null}
            </Card>
            <Text
              accessibilityRole="header"
              variant="heading"
              style={styles.subtitle}
            >
              {BREWS_HEADING}
            </Text>
            {/* In the header, so a failed refresh shows beside Brews already read. */}
            {brews.isError ? (
              <View style={styles.error}>
                <Text accessibilityRole="alert" variant="error">
                  {apiErrorMessage(brews.error, ERROR_LOAD_BREWS)}
                </Text>
                <Button
                  title={retrying ? TRYING_AGAIN : TRY_AGAIN}
                  variant="outline"
                  accessibilityState={{ disabled: retrying, busy: retrying }}
                  disabled={retrying}
                  onPress={() => void brews.refetch()}
                />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          brews.isPending ? (
            <View accessibilityLabel={LOADING_BREWS}>
              <ActivityIndicator color={theme.colors.primary} />
            </View>
          ) : brews.isError ? undefined : (
            <Text variant="muted">{EMPTY_BREWS}</Text>
          )
        }
        renderItem={({ item }) => (
          <Card
            testID={`${BREW_ROW_TEST_ID_PREFIX}${item.id}`}
            style={item.sealed && styles.sealed}
          >
            <OpenBrew id={item.id} onOpen={() => onOpenBrew(item)}>
              <Text variant="muted">
                {item.method} · {item.createdAt.toLocaleDateString()}
              </Text>
              <Text testID={BREW_SUMMARY_TEST_ID}>{brewSummary(item)}</Text>
            </OpenBrew>
            <DialedInToggle
              api={dialedIn}
              userId={userId}
              brew={item}
              coffeeName={coffee.name}
            />
          </Card>
        )}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  list: { flex: 1, width: '100%' },
  content: {
    gap: theme.space(3),
    paddingHorizontal: theme.space(4),
    paddingBottom: theme.space(8),
  },
  header: { gap: theme.space(3) },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.space(4),
    paddingBottom: theme.space(3),
  },
  subtitle: { marginTop: theme.space(2) },
  field: { gap: theme.space(0.5) },
  measure: { position: 'absolute', left: 0, right: 0, opacity: 0 },
  showMore: { alignSelf: 'flex-start' },
  // Bold, not terracotta: terracotta text on a white card is only 3.7:1.
  dialedIn: { fontWeight: '600' },
  error: { alignItems: 'center', gap: theme.space(2) },
  sealed: { opacity: 0.6 },
})
