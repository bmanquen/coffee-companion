import { Stack, router } from 'expo-router'
import { useState } from 'react'
import { CoffeeForm } from '../../../src/coffees/CoffeeForm'
import { useSignedIn } from '../../../src/home/signed-in'

export default function NewCoffee() {
  const [saving, setSaving] = useState(false)
  const { apis, userId } = useSignedIn()
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <CoffeeForm
        api={apis.coffees}
        userId={userId}
        coffee={null}
        onSaved={() => router.dismissTo('/coffees')}
        onBack={() => router.back()}
        onSavingChange={setSaving}
      />
    </>
  )
}
