import { router } from 'expo-router'
import { AccountScreen } from '../../../src/account/AccountScreen'
import { useSignedIn } from '../../../src/home/signed-in'

export default function AccountTab() {
  const {
    apis,
    userId,
    name,
    email,
    onSignOut,
    signOutError,
    espresso,
    brewSaving,
  } = useSignedIn()
  return (
    <AccountScreen
      api={apis.account}
      userId={userId}
      name={name}
      email={email}
      saving={espresso.busy || brewSaving}
      signOutError={signOutError}
      onSignOut={onSignOut}
      onOpenEquipment={() => router.push('/equipment')}
    />
  )
}
