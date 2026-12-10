import { useQuery } from '@tanstack/react-query'
import { Stack, router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { DismissTo } from '../../../../src/home/dismiss-to'
import { apiErrorMessage } from '../../../../src/api-error'
import {
  ERROR_LOAD_EQUIPMENT,
  LOADING_EQUIPMENT,
} from '../../../../src/equipment/copy'
import { EquipmentForm } from '../../../../src/equipment/EquipmentForm'
import { EQUIPMENT_QUERY_KEY } from '../../../../src/equipment/EquipmentList'
import { LoadError } from '../../../../src/home/load-error'
import { Loading } from '../../../../src/home/loading'
import { useSignedIn } from '../../../../src/home/signed-in'
import { useLeaveWhenFocused } from '../../../../src/home/use-leave'
import { isGearKind } from '../../../../src/equipment/types'
import type { OpenGear } from '../../../../src/equipment/EquipmentList'
import type { Equipment } from '../../../../src/equipment/types'

function findGear(
  equipment: Equipment | undefined,
  kind: string,
  id: string,
): OpenGear | null {
  if (kind === 'grinder') {
    const gear = equipment?.grinders.find((each) => each.id === id)
    return gear ? { kind, gear } : null
  }
  if (kind === 'device') {
    const gear = equipment?.devices.find((each) => each.id === id)
    return gear ? { kind, gear } : null
  }
  return null
}

export default function EditGear() {
  const focused = useIsFocused()
  const [saving, setSaving] = useState(false)
  const leave = useLeaveWhenFocused()
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>()
  const { apis, userId } = useSignedIn()
  const equipment = useQuery({
    queryKey: [EQUIPMENT_QUERY_KEY, userId],
    queryFn: () => apis.equipment.list(),
  })
  if (!isGearKind(kind)) return <DismissTo href="/equipment" />
  if (!equipment.data && equipment.errorUpdateCount > 0) {
    return (
      <LoadError
        message={apiErrorMessage(equipment.error, ERROR_LOAD_EQUIPMENT)}
        retrying={equipment.isFetching}
        onRetry={() => void equipment.refetch()}
        onBack={() => router.back()}
      />
    )
  }
  if (equipment.isPending) return <Loading label={LOADING_EQUIPMENT} />
  const open = findGear(equipment.data, kind, id)
  if (!open) return <DismissTo href="/equipment" />
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <EquipmentForm
        active={focused}
        api={apis.equipment}
        userId={userId}
        open={open}
        onDone={() =>
          leave(() => router.dismissTo(`/equipment?kind=${open.kind}`))
        }
        onBack={() => router.back()}
        onSavingChange={setSaving}
      />
    </>
  )
}
