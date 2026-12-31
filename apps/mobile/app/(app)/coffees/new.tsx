import { Stack, router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { CoffeeForm } from '../../../src/coffees/CoffeeForm'
import { SETUP_RETURN } from '../../../src/home/brew-setup'
import { useSignedIn } from '../../../src/home/signed-in'
import { useLeaveWhenFocused } from '../../../src/home/use-leave'

export default function NewCoffee() {
  const focused = useIsFocused()
  const [saving, setSaving] = useState(false)
  const leave = useLeaveWhenFocused()
  const { apis, userId } = useSignedIn()
  const { from } = useLocalSearchParams<{ from?: string }>()
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <CoffeeForm
        active={focused}
        api={apis.coffees}
        userId={userId}
        coffee={null}
        onSaved={() =>
          leave(() =>
            from === SETUP_RETURN && router.canGoBack()
              ? router.back()
              : router.dismissTo('/coffees'),
          )
        }
        onBack={() => router.back()}
        onSavingChange={setSaving}
      />
    </>
  )
}
