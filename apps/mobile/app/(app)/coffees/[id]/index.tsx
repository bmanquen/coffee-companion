import { Redirect, router, useIsFocused } from 'expo-router'
import { CoffeeDetail } from '../../../../src/coffees/CoffeeDetail'
import { LOADING_COFFEES } from '../../../../src/coffees/copy'
import { Loading } from '../../../../src/home/loading'
import { useSignedIn } from '../../../../src/home/signed-in'
import { useCoffeeParam } from '../../../../src/home/use-coffee'

export default function CoffeeScreen() {
  const focused = useIsFocused()
  const { apis, userId } = useSignedIn()
  const { pending, coffee } = useCoffeeParam()
  if (pending) return <Loading label={LOADING_COFFEES} />
  if (!coffee) return <Redirect href="/coffees" />
  return (
    <CoffeeDetail
      active={focused}
      api={apis.coffees}
      userId={userId}
      coffee={coffee}
      onBack={() => router.back()}
      onEdit={() => router.push(`/coffees/${coffee.id}/edit`)}
    />
  )
}
