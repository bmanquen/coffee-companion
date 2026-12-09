import { useQuery } from '@tanstack/react-query'
import { StyleSheet } from 'react-native'
import { brewSummary } from '../coffees/brews'
import { Card } from '../ui/card'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import { DIALED_IN_REFERENCE_QUERY_KEY } from './DialedInToggle'
import { DIALED_IN_REFERENCE_TEST_ID, referenceHeading } from './copy'
import { BREWING_METHOD } from './types'
import type { BrewMethod } from '../coffees/types'
import type { DialedInApi } from './types'

export function DialedInReference({
  api,
  userId,
  method,
  coffeeId,
  brewingDeviceId,
}: {
  api: DialedInApi
  userId: string
  method: BrewMethod
  coffeeId: string
  brewingDeviceId: string
}) {
  const brewingMethod = BREWING_METHOD[method]
  const enabled = Boolean(coffeeId && brewingDeviceId)
  const { data } = useQuery({
    queryKey: [
      DIALED_IN_REFERENCE_QUERY_KEY,
      userId,
      coffeeId,
      brewingMethod,
      brewingDeviceId,
    ],
    queryFn: ({ signal }) =>
      api.reference({ coffeeId, brewingMethod, brewingDeviceId }, signal),
    enabled,
  })
  if (!enabled || !data) return null
  const heading = referenceHeading(data.deviceName)
  return (
    <Card
      testID={DIALED_IN_REFERENCE_TEST_ID}
      accessibilityLabel={heading}
      style={styles.reference}
    >
      <Text variant="label">{heading}</Text>
      <Text variant="muted">{brewSummary({ ...data, method })}</Text>
    </Card>
  )
}

const styles = StyleSheet.create({
  reference: {
    gap: theme.space(1),
    paddingVertical: theme.space(2),
    paddingHorizontal: theme.space(3),
    borderColor: theme.colors.primary,
    boxShadow: 'none',
  },
})
