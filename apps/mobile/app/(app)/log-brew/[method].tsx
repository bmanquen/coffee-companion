import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { useSignedIn } from '../../../src/home/signed-in'
import { METHOD_BREW_KINDS } from '../../../src/method-brew/copy'
import { MethodBrewForm } from '../../../src/method-brew/MethodBrewForm'

export default function LogBrew() {
  const { method } = useLocalSearchParams<{ method: string }>()
  const { userId, brewApi, brewSaving, setBrewSaving } = useSignedIn()
  const kind = METHOD_BREW_KINDS.find((each) => each.id === method)
  if (!kind) return <Redirect href="/" />
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !brewSaving }} />
      <MethodBrewForm
        kind={kind}
        api={brewApi[kind.id]}
        userId={userId}
        onSaved={() => router.back()}
        onBack={() => router.back()}
        onSavingChange={setBrewSaving}
      />
    </>
  )
}
