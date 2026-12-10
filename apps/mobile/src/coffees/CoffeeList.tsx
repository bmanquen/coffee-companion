import { coffeeMatchesSearch } from '@coffee-companion/brew-display'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  TextInput,
  View,
} from 'react-native'
import { apiErrorMessage } from '../api-error'
import { TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { Button } from '../ui/button'
import { ListRow } from '../ui/list-row'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  ADD_COFFEE,
  ADD_COFFEE_TEST_ID,
  COFFEES_HEADING,
  COFFEE_LIST_TEST_ID,
  COFFEE_ROW_TEST_ID_PREFIX,
  COFFEE_SEARCH_TEST_ID,
  EMPTY_COFFEES,
  ERROR_LOAD_COFFEES,
  LOADING_COFFEES,
  NO_MATCHING_COFFEES,
  SEARCH_COFFEES,
} from './copy'
import type { CoffeeRow, CoffeesApi } from './types'

export const COFFEES_QUERY_KEY = 'coffees'
export const COFFEE_BREWS_QUERY_KEY = 'coffee-brews'

export function useCoffees(api: CoffeesApi, userId: string) {
  return useQuery({
    queryKey: [COFFEES_QUERY_KEY, userId],
    queryFn: () => api.list(),
  })
}

function originSummary(coffee: CoffeeRow): string {
  return coffee.origins
    .map((o) => [o.country?.name, o.region?.name].filter(Boolean).join(', '))
    .filter(Boolean)
    .join(' · ')
}

export function CoffeeList({
  api,
  userId,
  search,
  onSearch,
  onOpen,
  onAdd,
}: {
  api: CoffeesApi
  userId: string
  // Held by the caller, so it survives opening a Coffee and coming back.
  search: string
  onSearch: (search: string) => void
  onOpen: (coffee: CoffeeRow) => void
  onAdd: () => void
}) {
  const coffees = useCoffees(api, userId)
  const rows = useMemo(
    () => (coffees.data ?? []).filter((c) => coffeeMatchesSearch(search, c)),
    [coffees.data, search],
  )
  const retrying = coffees.isFetching

  return (
    <FlatList
      testID={COFFEE_LIST_TEST_ID}
      accessibilityLabel={COFFEES_HEADING}
      style={styles.list}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      data={rows}
      keyExtractor={(coffee) => coffee.id}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text accessibilityRole="header" variant="title">
              {COFFEES_HEADING}
            </Text>
            <Button
              testID={ADD_COFFEE_TEST_ID}
              title={ADD_COFFEE}
              icon={{ ios: 'plus', android: 'add' }}
              size="sm"
              onPress={onAdd}
            />
          </View>
          {coffees.data && coffees.data.length > 0 ? (
            <TextInput
              testID={COFFEE_SEARCH_TEST_ID}
              accessibilityLabel={SEARCH_COFFEES}
              placeholder={SEARCH_COFFEES}
              value={search}
              onChangeText={onSearch}
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="while-editing"
              returnKeyType="search"
              placeholderTextColor={theme.colors.mutedForeground}
              style={styles.search}
            />
          ) : null}
          {/* In the header, so a failed refresh shows beside Coffees already read. */}
          {coffees.isError ? (
            <View style={styles.error}>
              <Text accessibilityRole="alert" variant="error">
                {apiErrorMessage(coffees.error, ERROR_LOAD_COFFEES)}
              </Text>
              <Button
                title={retrying ? TRYING_AGAIN : TRY_AGAIN}
                variant="outline"
                accessibilityState={{ disabled: retrying, busy: retrying }}
                disabled={retrying}
                onPress={() => void coffees.refetch()}
              />
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        coffees.isPending ? (
          <View accessibilityLabel={LOADING_COFFEES}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : coffees.isError ? undefined : (
          <Text variant="muted">
            {coffees.data.length === 0 ? EMPTY_COFFEES : NO_MATCHING_COFFEES}
          </Text>
        )
      }
      renderItem={({ item }) => {
        const origin = originSummary(item)
        return (
          <ListRow
            testID={`${COFFEE_ROW_TEST_ID_PREFIX}${item.id}`}
            onPress={() => onOpen(item)}
          >
            <Text style={styles.name}>{item.name}</Text>
            {item.roaster ? (
              <Text variant="muted">{item.roaster.name}</Text>
            ) : null}
            {origin ? <Text variant="muted">{origin}</Text> : null}
          </ListRow>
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
  header: { gap: theme.space(3), paddingBottom: theme.space(2) },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  // Web's Input.
  search: {
    ...theme.fontSize.base,
    color: theme.colors.foreground,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.input,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.space(3),
    minHeight: 44,
  },
  error: { alignItems: 'center', gap: theme.space(2) },
  name: { fontWeight: '600' },
})
