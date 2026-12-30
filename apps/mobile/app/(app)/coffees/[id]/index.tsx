import { router, useIsFocused } from 'expo-router'
import { DismissTo } from '../../../../src/home/dismiss-to'
import { CoffeeDetail } from '../../../../src/coffees/CoffeeDetail'
import { LOADING_COFFEES } from '../../../../src/coffees/copy'
import { LoadError } from '../../../../src/home/load-error'
import { Loading } from '../../../../src/home/loading'
import { useSignedIn } from '../../../../src/home/signed-in'
import { useCoffeeParam } from '../../../../src/home/use-coffee'
import { BREW_METHODS } from '../../../../src/method-brew/copy'

export default function CoffeeScreen() {
  const focused = useIsFocused()
  const { apis, userId } = useSignedIn()
  const { pending, failed, errorMessage, retrying, retry, coffee } =
    useCoffeeParam()
  if (failed) {
    return (
      <LoadError
        message={errorMessage}
        retrying={retrying}
        onRetry={retry}
        onBack={() => router.back()}
      />
    )
  }
  if (pending) return <Loading label={LOADING_COFFEES} />
  if (!coffee) return <DismissTo href="/coffees" />
  return (
    <CoffeeDetail
      active={focused}
      api={apis.coffees}
      dialedIn={apis.dialedIn}
      userId={userId}
      coffee={coffee}
      onBack={() => router.back()}
      onEdit={() => router.push(`/coffees/${coffee.id}/edit`)}
      onOpenBrew={(brew) => {
        const method = BREW_METHODS.find((each) => each.name === brew.method)
        if (method) router.push(`/brews/${method.id}/${brew.id}`)
      }}
    />
  )
}
