import { router } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { BACK } from '../../../src/equipment/copy'
import { EquipmentList } from '../../../src/equipment/EquipmentList'
import { useSignedIn } from '../../../src/home/signed-in'
import { BackButton } from '../../../src/ui/button'
import { theme } from '../../../src/ui/theme'

export default function EquipmentScreen() {
  const { apis, userId } = useSignedIn()
  return (
    <View style={styles.fill}>
      <BackButton
        title={BACK}
        onPress={() => router.back()}
        style={styles.back}
      />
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
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  back: {
    alignSelf: 'flex-start',
    marginHorizontal: theme.space(4),
    marginBottom: theme.space(2),
  },
})
