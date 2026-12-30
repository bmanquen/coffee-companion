import { router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { BrewDetail } from '../../../../src/brew-detail/BrewDetail'
import { DismissTo } from '../../../../src/home/dismiss-to'
import { useSignedIn } from '../../../../src/home/signed-in'
import { BREW_METHODS } from '../../../../src/method-brew/copy'

export default function BrewScreen() {
  const focused = useIsFocused()
  const { method, id } = useLocalSearchParams<{ method: string; id: string }>()
  const { userId, apis } = useSignedIn()
  const known = BREW_METHODS.find((each) => each.id === method)
  if (!known || !id) return <DismissTo href="/" />
  return (
    <BrewDetail
      active={focused}
      api={apis.brews}
      dialedIn={apis.dialedIn}
      userId={userId}
      method={known.id}
      id={id}
      onBack={() => router.back()}
    />
  )
}
