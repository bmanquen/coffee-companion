import { Stack, router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { DismissTo } from '../../../src/home/dismiss-to'
import { useSignedIn } from '../../../src/home/signed-in'
import { useLeaveWhenFocused } from '../../../src/home/use-leave'
import { METHOD_BREW_KINDS } from '../../../src/method-brew/copy'
import { MethodBrewForm } from '../../../src/method-brew/MethodBrewForm'

export default function LogBrew() {
  const focused = useIsFocused()
  const { method } = useLocalSearchParams<{ method: string }>()
  const { userId, apis, brewApi } = useSignedIn()
  const [saving, setSaving] = useState(false)
  const leave = useLeaveWhenFocused()
  const kind = METHOD_BREW_KINDS.find((each) => each.id === method)
  if (!kind) return <DismissTo href="/" />
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <MethodBrewForm
        active={focused}
        kind={kind}
        api={brewApi[kind.id]}
        dialedIn={apis.dialedIn}
        userId={userId}
        onSaved={() => leave(() => router.back())}
        onBack={() => router.back()}
        onSavingChange={setSaving}
      />
    </>
  )
}
