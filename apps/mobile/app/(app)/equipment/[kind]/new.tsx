import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { EquipmentForm } from '../../../../src/equipment/EquipmentForm'
import { isGearKind } from '../../../../src/equipment/types'
import { useSignedIn } from '../../../../src/home/signed-in'

export default function NewGear() {
  const [saving, setSaving] = useState(false)
  const { kind } = useLocalSearchParams<{ kind: string }>()
  const { apis, userId } = useSignedIn()
  if (!isGearKind(kind)) return <Redirect href="/equipment" />
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <EquipmentForm
        api={apis.equipment}
        userId={userId}
        open={{ kind, gear: null }}
        onDone={() => router.dismissTo('/equipment')}
        onBack={() => router.back()}
        onSavingChange={setSaving}
      />
    </>
  )
}
