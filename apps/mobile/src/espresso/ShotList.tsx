import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native'
import { coffeeOptionLabel } from '@coffee-companion/brew-display'
import { ESPRESSO_SHOT_PAGE_SIZE } from '@coffee-companion/api/lib/espresso'
import { Button } from '../ui/button'
import { Card } from '../ui/card'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import { NoMatchingBrews } from '../brew-filters/BrewFilters'
import { DialedInToggle } from '../dialed-in/DialedInToggle'
import { OpenBrew } from '../brew-detail/OpenBrew'
import {
  EMPTY_SHOTS,
  ESPRESSO_HEADING,
  LOADING_MORE_SHOTS,
  LOADING_SHOTS,
  LOAD_MORE_SHOTS,
  LOG_SHOT,
  LOG_SHOT_TEST_ID,
  SHOT_LIST_A11Y_LABEL,
  SHOT_LIST_TEST_ID,
  SHOT_ROW_TEST_ID_PREFIX,
  SHOT_SUMMARY_TEST_ID,
  TRY_AGAIN,
} from './copy'
import { shotSummary } from './draft'
import type { ReactElement } from 'react'
import type { DialedInApi } from '../dialed-in/types'
import type { ShotRow } from './types'

const NO_SHOT_ROWS: Array<ShotRow> = []

export function ShotList({
  shots,
  canLog,
  hasMore,
  refreshing,
  loading,
  loadingMore,
  loadMoreError,
  failed,
  onLogShot,
  onOpenShot,
  onEndReached,
  dialedIn,
  userId,
  filtering,
  onClearFilters,
  setup,
}: {
  shots: Array<ShotRow> | null
  canLog: boolean
  hasMore: boolean
  refreshing: boolean
  loading: boolean
  loadingMore: boolean
  loadMoreError: string | null
  failed: boolean
  onLogShot: () => void
  onOpenShot: (id: string) => void
  onEndReached: () => void
  dialedIn: DialedInApi
  userId: string
  filtering: boolean
  onClearFilters: () => void
  setup?: ReactElement
}) {
  const rows = shots ?? NO_SHOT_ROWS
  // A failed next page stays failed until Retry; scroll must not retry it.
  const handleEndReached = () => {
    if (loadMoreError) return
    onEndReached()
  }

  return (
    <FlatList
      accessibilityLabel={SHOT_LIST_A11Y_LABEL}
      testID={SHOT_LIST_TEST_ID}
      style={styles.list}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      data={rows}
      extraData={`${loading}:${failed}:${loadingMore}:${loadMoreError ?? ''}:${rows.length}:${hasMore}:${refreshing}`}
      initialNumToRender={ESPRESSO_SHOT_PAGE_SIZE}
      keyExtractor={(shot) => shot.id}
      onEndReached={handleEndReached}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text accessibilityRole="header" variant="heading">
            {ESPRESSO_HEADING}
          </Text>
          <Button
            testID={LOG_SHOT_TEST_ID}
            title={LOG_SHOT}
            size="sm"
            disabled={!canLog}
            onPress={onLogShot}
          />
        </View>
      }
      ListEmptyComponent={
        loading ? (
          <View accessibilityLabel={LOADING_SHOTS}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : failed && rows.length === 0 ? undefined : filtering ? (
          <NoMatchingBrews onClear={onClearFilters} />
        ) : (
          (setup ?? <Text variant="muted">{EMPTY_SHOTS}</Text>)
        )
      }
      ListFooterComponent={
        loadingMore ? (
          <View accessibilityLabel={LOADING_MORE_SHOTS}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : loadMoreError ? (
          <View style={styles.footerError}>
            <Text accessibilityRole="alert" variant="error">
              {loadMoreError}
            </Text>
            <Button
              title={TRY_AGAIN}
              variant="outline"
              onPress={onEndReached}
            />
          </View>
        ) : hasMore && rows.length > 0 ? (
          // Reaching the end during a refresh requests nothing, and the list
          // will not fire onEndReached again at the same height.
          <Button
            title={LOAD_MORE_SHOTS}
            variant="outline"
            accessibilityState={{ disabled: refreshing }}
            disabled={refreshing}
            onPress={onEndReached}
          />
        ) : undefined
      }
      renderItem={({ item }) => (
        <Card testID={`${SHOT_ROW_TEST_ID_PREFIX}${item.id}`}>
          <OpenBrew id={item.id} onOpen={() => onOpenShot(item.id)}>
            <Text style={styles.name} numberOfLines={2}>
              {item.coffeeName}
            </Text>
            {item.roasterName ? (
              <Text variant="muted" numberOfLines={1}>
                {item.roasterName}
              </Text>
            ) : null}
            <Text testID={SHOT_SUMMARY_TEST_ID} variant="muted">
              {shotSummary(item)}
            </Text>
          </OpenBrew>
          <DialedInToggle
            api={dialedIn}
            userId={userId}
            brew={{ ...item, method: 'Espresso' }}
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
  list: {
    flex: 1,
    width: '100%',
  },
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
  name: {
    fontWeight: '600',
  },
  footerError: {
    gap: theme.space(2),
    paddingVertical: theme.space(3),
    alignItems: 'center',
  },
})
