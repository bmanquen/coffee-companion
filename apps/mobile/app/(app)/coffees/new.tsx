import { Stack, router, useIsFocused } from 'expo-router'
import { useState } from 'react'
import { CoffeeForm } from '../../../src/coffees/CoffeeForm'
import { useSignedIn } from '../../../src/home/signed-in'
import { useLeaveWhenFocused } from '../../../src/home/use-leave'

export default function NewCoffee() {
  const focused = useIsFocused()
  const [saving, setSaving] = useState(false)
  const leave = useLeaveWhenFocused()
  const { apis, userId } = useSignedIn()
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <CoffeeForm
        active={focused}
        api={apis.coffees}
        userId={userId}
        coffee={null}
        onSaved={() => leave(() => router.dismissTo('/coffees'))}
        onBack={() => router.back()}
        onSavingChange={setSaving}
      />
    </>
  )
}
