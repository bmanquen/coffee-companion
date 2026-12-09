import type { MobileBrewMethod } from '../method-brew/copy'

export type BrewFilters = {
  coffeeId: string | null
  dialedInOnly: boolean
}

export const NO_BREW_FILTERS: BrewFilters = {
  coffeeId: null,
  dialedInOnly: false,
}

export function isFiltering(filters: BrewFilters) {
  return filters.coffeeId !== null || filters.dialedInOnly
}

export type BrewCoffeeIdsApi = (
  method: MobileBrewMethod,
) => Promise<Array<string>>

export const idleBrewCoffeeIdsApi: BrewCoffeeIdsApi = () => Promise.resolve([])
