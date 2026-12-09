import { useIsFocused } from 'expo-router'
import { DialedInList } from '../../../src/dialed-in/DialedInList'
import { useSignedIn } from '../../../src/home/signed-in'

export default function DialedInTab() {
  const focused = useIsFocused()
  const { apis, userId } = useSignedIn()
  return <DialedInList active={focused} api={apis.dialedIn} userId={userId} />
}
