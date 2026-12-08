import { router } from 'expo-router'
import { CoffeeForm } from '../../../src/coffees/CoffeeForm'
import { useSignedIn } from '../../../src/home/signed-in'

export default function NewCoffee() {
  const { apis, userId } = useSignedIn()
  return (
    <CoffeeForm
      api={apis.coffees}
      userId={userId}
      coffee={null}
      onSaved={() => router.dismissTo('/coffees')}
      onBack={() => router.back()}
    />
  )
}
