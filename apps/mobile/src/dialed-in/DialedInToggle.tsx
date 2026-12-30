import { useMutation, useQueryClient } from '@tanstack/react-query'
import { StyleSheet, View } from 'react-native'
import {
  COFFEES_QUERY_KEY,
  COFFEE_BREWS_QUERY_KEY,
} from '../coffees/CoffeeList'
import { DIALED_IN } from '../coffees/copy'
import { ESPRESSO_SHOTS_QUERY_KEY } from '../espresso/use-espresso-catalog'
import { METHOD_BREW_KINDS } from '../method-brew/copy'
import { BREW_DETAIL_QUERY_KEY } from '../brew-detail/copy'
import { Button } from '../ui/button'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  DIALED_IN_TOGGLE_TEST_ID_PREFIX,
  DIAL_IN,
  ERROR_DIAL_IN,
  clearLabel,
  markLabel,
} from './copy'
import { BREWING_METHOD } from './types'
import type { BrewRow } from '../coffees/types'
import type { DialedInApi } from './types'

export const DIALED_IN_REFERENCE_QUERY_KEY = 'dialed-in-reference'

const MARKED_QUERY_KEYS = [
  DIALED_IN_REFERENCE_QUERY_KEY,
  COFFEES_QUERY_KEY,
  COFFEE_BREWS_QUERY_KEY,
  ESPRESSO_SHOTS_QUERY_KEY,
  BREW_DETAIL_QUERY_KEY,
  ...METHOD_BREW_KINDS.map((kind) => kind.queryKey),
]

type ToggleBrew = Pick<
  BrewRow,
  'id' | 'method' | 'brewingDeviceId' | 'isDialedIn' | 'sealed'
>

export function DialedInToggle({
  brew,
  ...props
}: {
  api: DialedInApi
  userId: string
  brew: ToggleBrew
  coffeeName: string
}) {
  if (brew.sealed || !brew.brewingDeviceId) return null
  return (
    <Toggle
      {...props}
      brew={{ ...brew, brewingDeviceId: brew.brewingDeviceId }}
    />
  )
}

function Toggle({
  api,
  userId,
  brew,
  coffeeName,
}: {
  api: DialedInApi
  userId: string
  brew: ToggleBrew & { brewingDeviceId: string }
  coffeeName: string
}) {
  const queryClient = useQueryClient()
  const refreshMarked = () =>
    Promise.all(
      MARKED_QUERY_KEYS.map((key) =>
        queryClient.invalidateQueries({ queryKey: [key, userId] }),
      ),
    )
  const toggle = useMutation({
    mutationFn: () =>
      brew.isDialedIn
        ? api.unset(brew.id)
        : api.set({
            brewingMethod: BREWING_METHOD[brew.method],
            brewingDeviceId: brew.brewingDeviceId,
            brewId: brew.id,
          }),
    onSuccess: refreshMarked,
    onError: () => {
      void refreshMarked()
    },
  })
  return (
    <View style={styles.toggle}>
      <Button
        testID={`${DIALED_IN_TOGGLE_TEST_ID_PREFIX}${brew.id}`}
        title={brew.isDialedIn ? DIALED_IN : DIAL_IN}
        icon={{ ios: 'scope', android: 'my_location' }}
        variant={brew.isDialedIn ? 'default' : 'outline'}
        size="sm"
        loading={toggle.isPending}
        accessibilityLabel={
          brew.isDialedIn ? clearLabel(coffeeName) : markLabel(coffeeName)
        }
        accessibilityState={{ selected: brew.isDialedIn }}
        onPress={() => toggle.mutate()}
      />
      {toggle.isError ? (
        <Text accessibilityRole="alert" variant="error">
          {ERROR_DIAL_IN}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  toggle: { alignItems: 'flex-start', gap: theme.space(1) },
})
