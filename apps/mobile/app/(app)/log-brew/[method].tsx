import {
  Redirect,
  Stack,
  router,
  useIsFocused,
  useLocalSearchParams,
} from 'expo-router'
import { useCallback, useId, useState } from 'react'
import { useSignedIn } from '../../../src/home/signed-in'
import { useLeaveWhenFocused } from '../../../src/home/use-leave'
import { METHOD_BREW_KINDS } from '../../../src/method-brew/copy'
import { MethodBrewForm } from '../../../src/method-brew/MethodBrewForm'

export default function LogBrew() {
  const focused = useIsFocused()
  const { method } = useLocalSearchParams<{ method: string }>()
  const { userId, brewApi, markBrewSaving } = useSignedIn()
  const form = useId()
  const [saving, setSaving] = useState(false)
  const leave = useLeaveWhenFocused()
  const onSavingChange = useCallback(
    (next: boolean) => {
      setSaving(next)
      markBrewSaving(form, next)
    },
    [form, markBrewSaving],
  )
  const kind = METHOD_BREW_KINDS.find((each) => each.id === method)
  if (!kind) return <Redirect href="/" />
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <MethodBrewForm
        active={focused}
        kind={kind}
        api={brewApi[kind.id]}
        userId={userId}
        onSaved={() => leave(() => router.back())}
        onBack={() => router.back()}
        onSavingChange={onSavingChange}
      />
    </>
  )
}
