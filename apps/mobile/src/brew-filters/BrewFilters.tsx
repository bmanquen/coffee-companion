import { ESPRESSO_SHOT_Q_MAX } from '@coffee-companion/api/lib/espresso'
import {
  coffeeOptionLabel,
  coffeeRoaster,
} from '@coffee-companion/brew-display'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useCoffees } from '../coffees/CoffeeList'
import { ERROR_LOAD_COFFEES } from '../coffees/copy'
import { TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { Button } from '../ui/button'
import { ErrorBanner, SelectField } from '../ui/fields'
import { SearchField } from '../ui/search-field'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  ALL_COFFEES,
  ALL_COFFEES_OPTION_ID,
  BREW_COFFEE_IDS_QUERY_KEY,
  BREW_SEARCH_TEST_ID,
  CLEAR_FILTERS,
  CLEAR_FILTERS_TEST_ID,
  DIALED_IN_ONLY,
  DIALED_IN_ONLY_TEST_ID,
  LABEL_FILTER_COFFEE,
  NO_MATCHING_BREWS,
  NO_MATCHING_BREWS_TEST_ID,
  SEARCH_BREWS,
} from './copy'
import type { CoffeesApi } from '../coffees/types'
import type { MobileBrewMethod } from '../method-brew/copy'
import type { BrewCoffeeIdsApi, BrewFilters } from './types'

export function BrewFilterBar({
  method,
  filters,
  onChange,
  search,
  onSearch,
  coffeeIds,
  coffees,
  userId,
}: {
  method: MobileBrewMethod
  filters: BrewFilters
  onChange: (filters: BrewFilters) => void
  search: string
  onSearch: (search: string) => void
  coffeeIds: BrewCoffeeIdsApi
  coffees: CoffeesApi
  userId: string
}) {
  const brewed = useQuery({
    queryKey: [BREW_COFFEE_IDS_QUERY_KEY, userId, method],
    queryFn: () => coffeeIds(method),
  })
  const library = useCoffees(coffees, userId)
  const options = useMemo(() => {
    const used = new Set(brewed.data)
    const brewedCoffees = (library.data ?? [])
      .filter((coffee) => used.has(coffee.id))
      .map((coffee) => ({
        id: coffee.id,
        name: coffee.name,
        label: coffeeOptionLabel(coffee),
        detail: coffeeRoaster(coffee),
      }))
      .sort((a, b) => a.label.localeCompare(b.label))
    return [{ id: ALL_COFFEES_OPTION_ID, name: ALL_COFFEES }, ...brewedCoffees]
  }, [brewed.data, library.data])
  const failed = [brewed, library].filter((query) => query.isError)
  const retrying = failed.some((query) => query.isFetching)

  return (
    <View style={styles.filters}>
      <SearchField
        testID={BREW_SEARCH_TEST_ID}
        label={SEARCH_BREWS}
        value={search}
        onChange={onSearch}
        maxLength={ESPRESSO_SHOT_Q_MAX}
      />
      {failed.length > 0 ? (
        <View style={styles.retry}>
          <ErrorBanner message={ERROR_LOAD_COFFEES} />
          <Button
            title={retrying ? TRYING_AGAIN : TRY_AGAIN}
            variant="outline"
            size="sm"
            accessibilityState={{ disabled: retrying }}
            disabled={retrying}
            onPress={() => {
              for (const query of failed) void query.refetch()
            }}
          />
        </View>
      ) : null}
      <View style={styles.bar}>
        <View style={styles.coffee}>
          <SelectField
            label={LABEL_FILTER_COFFEE}
            value={filters.coffeeId ?? ALL_COFFEES_OPTION_ID}
            options={options}
            placeholder={ALL_COFFEES}
            onChange={(id) =>
              onChange({
                ...filters,
                coffeeId: id === ALL_COFFEES_OPTION_ID ? null : id,
              })
            }
          />
        </View>
        <Button
          testID={DIALED_IN_ONLY_TEST_ID}
          title={DIALED_IN_ONLY}
          variant={filters.dialedInOnly ? 'default' : 'outline'}
          accessibilityState={{ selected: filters.dialedInOnly }}
          style={filters.dialedInOnly ? styles.toggleOn : undefined}
          onPress={() =>
            onChange({ ...filters, dialedInOnly: !filters.dialedInOnly })
          }
        />
      </View>
    </View>
  )
}

export function NoMatchingBrews({ onClear }: { onClear: () => void }) {
  return (
    <View testID={NO_MATCHING_BREWS_TEST_ID} style={styles.empty}>
      <Text variant="muted">{NO_MATCHING_BREWS}</Text>
      <Button
        testID={CLEAR_FILTERS_TEST_ID}
        title={CLEAR_FILTERS}
        variant="outline"
        size="sm"
        onPress={onClear}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  filters: { gap: theme.space(2), paddingHorizontal: theme.space(4) },
  retry: { alignItems: 'flex-start', gap: theme.space(2) },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.space(3) },
  coffee: { flex: 1 },
  toggleOn: { borderWidth: 1, borderColor: theme.colors.primary },
  empty: { alignItems: 'flex-start', gap: theme.space(2) },
})
