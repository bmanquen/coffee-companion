import { useInfiniteQuery } from '@tanstack/react-query'
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native'
import { LOAD_MORE_SHOTS, TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { Button } from '../ui/button'
import { Card } from '../ui/card'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  EMPTY_POUR_OVER,
  ERROR_LOAD_POUR_OVER,
  LOADING_POUR_OVER,
  LOG_BREW,
  LOG_BREW_TEST_ID,
  POUR_OVER_HEADING,
  POUR_OVER_LIST_TEST_ID,
  POUR_OVER_ROW_TEST_ID_PREFIX,
  REFRESHING_POUR_OVER,
} from './copy'
import { pourOverSummary } from './draft'
import type { PourOverApi } from './types'

export const POUR_OVER_QUERY_KEY = 'pour-over-brews'

export function PourOverList({
  api,
  userId,
  onLog,
}: {
  api: PourOverApi
  userId: string
  onLog: () => void
}) {
  const brews = useInfiniteQuery({
    queryKey: [POUR_OVER_QUERY_KEY, userId],
    queryFn: ({ pageParam, signal }) => api.list(pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, page) => n + page.items.length, 0)
      return last.items.length > 0 && loaded < last.total ? loaded : undefined
    },
  })
  const rows = brews.data?.pages.flatMap((page) => page.items) ?? []
  // A failed later page keeps the rows already shown.
  const failedFirst = brews.isError && rows.length === 0
  // Rows shown during a refresh may predate a brew that was just saved, so
  // logging waits for the fresh list rather than risk a duplicate.
  const refreshing = brews.isRefetching && !brews.isFetchingNextPage
  // Until a failed read of the list is retried, its rows may be stale too; a
  // retry with no rows yet is pending, not refetching.
  const stale =
    refreshing ||
    brews.isPending ||
    (brews.isError && !brews.isFetchNextPageError)

  return (
    <FlatList
      testID={POUR_OVER_LIST_TEST_ID}
      accessibilityLabel={POUR_OVER_HEADING}
      style={styles.list}
      contentContainerStyle={styles.content}
      data={rows}
      keyExtractor={(brew) => brew.id}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text accessibilityRole="header" variant="heading">
            {POUR_OVER_HEADING}
          </Text>
          <View style={styles.actions}>
            {refreshing ? (
              <View accessibilityLabel={REFRESHING_POUR_OVER}>
                <ActivityIndicator color={theme.colors.primary} />
              </View>
            ) : null}
            <Button
              testID={LOG_BREW_TEST_ID}
              title={LOG_BREW}
              size="sm"
              disabled={stale}
              accessibilityState={{ disabled: stale }}
              onPress={onLog}
            />
          </View>
        </View>
      }
      ListEmptyComponent={
        brews.isPending ? (
          <View accessibilityLabel={LOADING_POUR_OVER}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : failedFirst ? undefined : (
          <Text variant="muted">{EMPTY_POUR_OVER}</Text>
        )
      }
      ListFooterComponent={
        brews.isError ? (
          <View style={styles.footer}>
            <Text accessibilityRole="alert" variant="error">
              {ERROR_LOAD_POUR_OVER}
            </Text>
            <Button
              title={brews.isFetching ? TRYING_AGAIN : TRY_AGAIN}
              variant="outline"
              disabled={brews.isFetching}
              // A failed refresh is retried as one; paging on would skip it.
              onPress={() =>
                void (brews.isFetchNextPageError
                  ? brews.fetchNextPage()
                  : brews.refetch())
              }
            />
          </View>
        ) : brews.isFetchingNextPage ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : brews.hasNextPage ? (
          <Button
            title={LOAD_MORE_SHOTS}
            variant="outline"
            // Paging on would cancel the refresh and keep the old first page.
            disabled={refreshing}
            accessibilityState={{ disabled: refreshing }}
            onPress={() => void brews.fetchNextPage()}
          />
        ) : undefined
      }
      renderItem={({ item }) => (
        <Card testID={`${POUR_OVER_ROW_TEST_ID_PREFIX}${item.id}`}>
          <Text style={styles.name}>{item.coffeeName}</Text>
          <Text variant="muted">{pourOverSummary(item)}</Text>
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.space(2) },
  name: { fontWeight: '600' },
  footer: {
    gap: theme.space(2),
    paddingVertical: theme.space(3),
    alignItems: 'center',
  },
})
