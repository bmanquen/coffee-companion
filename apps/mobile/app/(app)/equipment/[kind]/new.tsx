import { Stack, router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { DismissTo } from '../../../../src/home/dismiss-to'
import { EquipmentForm } from '../../../../src/equipment/EquipmentForm'
import { SETUP_RETURN } from '../../../../src/home/brew-setup'
import { isGearKind } from '../../../../src/equipment/types'
import { useSignedIn } from '../../../../src/home/signed-in'
import { useLeaveWhenFocused } from '../../../../src/home/use-leave'

export default function NewGear() {
  const focused = useIsFocused()
  const [saving, setSaving] = useState(false)
  const leave = useLeaveWhenFocused()
  const { kind, type, from } = useLocalSearchParams<{
    kind: string
    type?: string
    from?: string
  }>()
  const { apis, userId } = useSignedIn()
  if (!isGearKind(kind)) return <DismissTo href="/equipment" />
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <EquipmentForm
        active={focused}
        api={apis.equipment}
        userId={userId}
        open={{ kind, gear: null }}
        typeName={type}
        onDone={() =>
          leave(() =>
            from === SETUP_RETURN && router.canGoBack()
              ? router.back()
              : router.dismissTo(`/equipment?kind=${kind}`),
          )
        }
        onBack={() => router.back()}
        onSavingChange={setSaving}
      />
    </>
  )
}
