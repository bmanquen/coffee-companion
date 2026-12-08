import { useLocalSearchParams } from 'expo-router'
import { useCoffees } from '../coffees/CoffeeList'
import { useSignedIn } from './signed-in'

export function useCoffeeParam() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { apis, userId } = useSignedIn()
  const coffees = useCoffees(apis.coffees, userId)
  return {
    pending: coffees.isPending,
    coffee: coffees.data?.find((coffee) => coffee.id === id) ?? null,
  }
}
