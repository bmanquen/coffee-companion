import { useInfiniteQuery } from '@tanstack/react-query'
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native'
import { coffeeOptionLabel } from '@coffee-companion/brew-display'
import { LOAD_MORE_SHOTS, TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { Button } from '../ui/button'
import { Card } from '../ui/card'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import { NoMatchingBrews } from '../brew-filters/BrewFilters'
import { isFiltering } from '../brew-filters/types'
import { DialedInToggle } from '../dialed-in/DialedInToggle'
import { OpenBrew } from '../brew-detail/OpenBrew'
import { LOG_BREW } from './copy'
import { methodBrewSummary } from './draft'
import type { MethodBrewKind } from './copy'
import type { BrewFilters } from '../brew-filters/types'
import type { ReactElement } from 'react'
import type { DialedInApi } from '../dialed-in/types'
import type { MethodBrewApi } from './types'

export function MethodBrewList({
  kind,
  api,
  userId,
  onLog,
  onOpen,
  dialedIn,
  filters,
  onClearFilters,
  setup,
  canLog,
}: {
  kind: MethodBrewKind
  api: MethodBrewApi
  dialedIn: DialedInApi
  userId: string
  onLog: () => void
  onOpen: (id: string) => void
  filters: BrewFilters
  onClearFilters: () => void
  setup?: ReactElement
  canLog: boolean
}) {
  const brews = useInfiniteQuery({
    queryKey: [kind.queryKey, userId, filters],
    queryFn: ({ pageParam, signal }) => api.list(pageParam, signal, filters),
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
      testID={kind.listTestId}
      accessibilityLabel={kind.name}
      style={styles.list}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      data={rows}
      keyExtractor={(brew) => brew.id}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text accessibilityRole="header" variant="heading">
            {kind.name}
          </Text>
          <View style={styles.actions}>
            {refreshing ? (
              <View accessibilityLabel={kind.refreshing}>
                <ActivityIndicator color={theme.colors.primary} />
              </View>
            ) : null}
            <Button
              testID={kind.logBrewTestId}
              title={LOG_BREW}
              size="sm"
              disabled={stale || !canLog}
              accessibilityState={{ disabled: stale || !canLog }}
              onPress={onLog}
            />
          </View>
        </View>
      }
      ListEmptyComponent={
        brews.isPending ? (
          <View accessibilityLabel={kind.loading}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : failedFirst ? undefined : isFiltering(filters) ? (
          <NoMatchingBrews onClear={onClearFilters} />
        ) : (
          (setup ?? <Text variant="muted">{kind.empty}</Text>)
        )
      }
      ListFooterComponent={
        brews.isError ? (
          <View style={styles.footer}>
            <Text accessibilityRole="alert" variant="error">
              {kind.errorLoad}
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
        <Card testID={`${kind.rowTestIdPrefix}${item.id}`}>
          <OpenBrew id={item.id} onOpen={() => onOpen(item.id)}>
            <Text style={styles.name} numberOfLines={2}>
              {item.coffeeName}
            </Text>
            {item.roasterName ? (
              <Text variant="muted" numberOfLines={1}>
                {item.roasterName}
              </Text>
            ) : null}
            <Text variant="muted">{methodBrewSummary(item, kind)}</Text>
          </OpenBrew>
          <DialedInToggle
            api={dialedIn}
            userId={userId}
            brew={{ ...item, method: kind.name }}
            coffeeName={coffeeOptionLabel({
              name: item.coffeeName,
              roaster: { name: item.roasterName },
            })}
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
