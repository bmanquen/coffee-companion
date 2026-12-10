import { router, useLocalSearchParams } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { BACK, EQUIPMENT_TITLE } from '../../../src/equipment/copy'
import { EquipmentList } from '../../../src/equipment/EquipmentList'
import { isGearKind } from '../../../src/equipment/types'
import { useSignedIn } from '../../../src/home/signed-in'
import { BackButton } from '../../../src/ui/button'
import { Text } from '../../../src/ui/text'
import { theme } from '../../../src/ui/theme'

export default function EquipmentScreen() {
  const { apis, userId } = useSignedIn()
  const params = useLocalSearchParams<{ kind?: string }>()
  const kind = isGearKind(params.kind) ? params.kind : 'grinder'
  return (
    <View style={styles.fill}>
      <BackButton
        title={BACK}
        onPress={() => router.back()}
        style={styles.back}
      />
      <Text accessibilityRole="header" variant="title" style={styles.title}>
        {EQUIPMENT_TITLE}
      </Text>
      <EquipmentList
        api={apis.equipment}
        userId={userId}
        kind={kind}
        onKindChange={(next) => router.setParams({ kind: next })}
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
  title: { marginHorizontal: theme.space(4), marginBottom: theme.space(4) },
})
