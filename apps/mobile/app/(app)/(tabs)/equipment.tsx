import { router } from 'expo-router'
import { EquipmentList } from '../../../src/equipment/EquipmentList'
import { useSignedIn } from '../../../src/home/signed-in'

export default function EquipmentTab() {
  const { apis, userId } = useSignedIn()
  return (
    <EquipmentList
      api={apis.equipment}
      userId={userId}
      onOpen={(open) =>
        router.push(
          open.gear
            ? `/equipment/${open.kind}/${open.gear.id}`
            : `/equipment/${open.kind}/new`,
        )
      }
    />
  )
}
