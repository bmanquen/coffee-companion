import { Redirect, Stack, router, useIsFocused } from 'expo-router'
import { useState } from 'react'
import { LOADING_COFFEES } from '../../../../src/coffees/copy'
import { CoffeeForm } from '../../../../src/coffees/CoffeeForm'
import { Loading } from '../../../../src/home/loading'
import { useSignedIn } from '../../../../src/home/signed-in'
import { useLeaveWhenFocused } from '../../../../src/home/use-leave'
import { useCoffeeParam } from '../../../../src/home/use-coffee'

export default function EditCoffee() {
  const focused = useIsFocused()
  const [saving, setSaving] = useState(false)
  const leave = useLeaveWhenFocused()
  const { apis, userId } = useSignedIn()
  const { pending, coffee } = useCoffeeParam()
  if (pending) return <Loading label={LOADING_COFFEES} />
  if (!coffee) return <Redirect href="/coffees" />
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <CoffeeForm
        active={focused}
        api={apis.coffees}
        userId={userId}
        coffee={coffee}
        // As on web, a saved Coffee lands back on the Coffees list.
        onSaved={() => leave(() => router.dismissTo('/coffees'))}
        onBack={() => router.back()}
        onSavingChange={setSaving}
      />
    </>
  )
}
