import { coffeeOptionLabel } from '@coffee-companion/brew-display'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useCoffees } from '../coffees/CoffeeList'
import { Button } from '../ui/button'
import { SelectField } from '../ui/fields'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  ALL_COFFEES,
  ALL_COFFEES_OPTION_ID,
  BREW_COFFEE_IDS_QUERY_KEY,
  CLEAR_FILTERS,
  CLEAR_FILTERS_TEST_ID,
  DIALED_IN_ONLY,
  DIALED_IN_ONLY_TEST_ID,
  LABEL_FILTER_COFFEE,
  NO_MATCHING_BREWS,
  NO_MATCHING_BREWS_TEST_ID,
} from './copy'
import type { CoffeesApi } from '../coffees/types'
import type { MobileBrewMethod } from '../method-brew/copy'
import type { BrewCoffeeIdsApi, BrewFilters } from './types'

export function BrewFilterBar({
  method,
  filters,
  onChange,
  coffeeIds,
  coffees,
  userId,
}: {
  method: MobileBrewMethod
  filters: BrewFilters
  onChange: (filters: BrewFilters) => void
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
      }))
      .sort((a, b) => a.label.localeCompare(b.label))
    return [{ id: ALL_COFFEES_OPTION_ID, name: ALL_COFFEES }, ...brewedCoffees]
  }, [brewed.data, library.data])

  return (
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
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: theme.space(3),
    paddingHorizontal: theme.space(4),
  },
  coffee: { flex: 1 },
  toggleOn: { borderWidth: 1, borderColor: theme.colors.primary },
  empty: { alignItems: 'flex-start', gap: theme.space(2) },
})
