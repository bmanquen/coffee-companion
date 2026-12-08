import { useLocalSearchParams } from 'expo-router'
import { apiErrorMessage } from '../api-error'
import { ERROR_LOAD_COFFEES } from '../coffees/copy'
import { useCoffees } from '../coffees/CoffeeList'
import { useSignedIn } from './signed-in'

export function useCoffeeParam() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { apis, userId } = useSignedIn()
  const coffees = useCoffees(apis.coffees, userId)
  return {
    pending: coffees.isPending,
    failed: !coffees.data && coffees.errorUpdateCount > 0,
    errorMessage: apiErrorMessage(coffees.error, ERROR_LOAD_COFFEES),
    retrying: coffees.isFetching,
    retry: () => void coffees.refetch(),
    coffee: coffees.data?.find((coffee) => coffee.id === id) ?? null,
  }
}
