import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native'
import { apiErrorMessage } from '../api-error'
import { brewSummary } from '../coffees/brews'
import { TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { Button } from '../ui/button'
import { Card } from '../ui/card'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import { DIALED_IN_QUERY_KEY, DialedInToggle } from './DialedInToggle'
import {
  DIALED_IN_HEADING,
  DIALED_IN_LIST_TEST_ID,
  DIALED_IN_ROW_TEST_ID_PREFIX,
  EMPTY_DIALED_IN,
  ERROR_LOAD_DIALED_IN,
  LOADING_DIALED_IN,
} from './copy'
import type { DialedInApi, DialedInRow } from './types'

const byCoffeeThenMethod = (a: DialedInRow, b: DialedInRow) =>
  a.coffeeName.localeCompare(b.coffeeName) || a.method.localeCompare(b.method)

export function DialedInList({
  api,
  userId,
  active = true,
}: {
  api: DialedInApi
  userId: string
  active?: boolean
}) {
  const dialedIn = useQuery({
    queryKey: [DIALED_IN_QUERY_KEY, userId],
    queryFn: ({ signal }) => api.list(signal),
    select: (rows) => [...rows].sort(byCoffeeThenMethod),
  })
  const { refetch } = dialedIn
  const wasActive = useRef(active)
  useEffect(() => {
    if (active && !wasActive.current) void refetch()
    wasActive.current = active
  }, [active, refetch])
  const retrying = dialedIn.isFetching

  return (
    <FlatList
      testID={DIALED_IN_LIST_TEST_ID}
      accessibilityLabel={DIALED_IN_HEADING}
      style={styles.list}
      contentContainerStyle={styles.content}
      data={dialedIn.data ?? []}
      keyExtractor={(row) => row.id}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text accessibilityRole="header" variant="heading">
            {DIALED_IN_HEADING}
          </Text>
          {dialedIn.isError ? (
            <View style={styles.error}>
              <Text accessibilityRole="alert" variant="error">
                {apiErrorMessage(dialedIn.error, ERROR_LOAD_DIALED_IN)}
              </Text>
              <Button
                title={retrying ? TRYING_AGAIN : TRY_AGAIN}
                variant="outline"
                accessibilityState={{ disabled: retrying, busy: retrying }}
                disabled={retrying}
                onPress={() => void refetch()}
              />
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        dialedIn.isPending ? (
          <View accessibilityLabel={LOADING_DIALED_IN}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : dialedIn.isError ? undefined : (
          <Text variant="muted">{EMPTY_DIALED_IN}</Text>
        )
      }
      renderItem={({ item }) => (
        <Card
          testID={`${DIALED_IN_ROW_TEST_ID_PREFIX}${item.id}`}
          style={item.sealed && styles.sealed}
        >
          <Text style={styles.name}>{item.coffeeName}</Text>
          <Text variant="muted">
            {[item.method, item.deviceName].filter(Boolean).join(' · ')}
          </Text>
          <Text>{brewSummary(item)}</Text>
          <DialedInToggle
            api={api}
            userId={userId}
            brew={item}
            coffeeName={item.coffeeName}
          />
        </Card>
      )}
    />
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
  name: { fontWeight: '600' },
  error: { alignItems: 'center', gap: theme.space(2) },
  sealed: { opacity: 0.6 },
})
