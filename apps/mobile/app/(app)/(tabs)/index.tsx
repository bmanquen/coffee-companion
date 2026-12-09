import { router } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { TRYING_AGAIN, TRY_AGAIN } from '../../../src/espresso/copy'
import { ShotList } from '../../../src/espresso/ShotList'
import { useSignedIn } from '../../../src/home/signed-in'
import {
  BREW_METHODS,
  LABEL_BREW_METHOD,
  METHOD_BREW_KINDS,
} from '../../../src/method-brew/copy'
import { MethodBrewList } from '../../../src/method-brew/MethodBrewList'
import { Button } from '../../../src/ui/button'
import { SelectField } from '../../../src/ui/fields'
import { Text } from '../../../src/ui/text'
import { theme } from '../../../src/ui/theme'
import type { MobileBrewMethod } from '../../../src/method-brew/copy'

export default function BrewsTab() {
  const { userId, apis, brewApi, espresso } = useSignedIn()
  const [method, setMethod] = useState<MobileBrewMethod>('espresso')
  const brewKind = METHOD_BREW_KINDS.find((kind) => kind.id === method)
  const {
    catalog,
    shots,
    hasMore,
    refreshing,
    loading,
    loadError,
    retrying,
    reload,
    loadMore,
    clearSaveError,
    loadingMore,
    loadMoreError,
  } = espresso

  return (
    <View style={styles.tab}>
      {loadError && !brewKind ? (
        <View style={styles.loadError}>
          <Text accessibilityRole="alert" variant="error">
            {loadError}
          </Text>
          <Button
            title={retrying ? TRYING_AGAIN : TRY_AGAIN}
            variant="outline"
            accessibilityState={{ disabled: retrying, busy: retrying }}
            disabled={retrying}
            onPress={reload}
          />
        </View>
      ) : null}
      <View style={styles.method}>
        <SelectField
          label={LABEL_BREW_METHOD}
          value={method}
          options={[...BREW_METHODS]}
          placeholder={LABEL_BREW_METHOD}
          onChange={(id) => {
            const picked = BREW_METHODS.find((option) => option.id === id)
            if (picked) setMethod(picked.id)
          }}
        />
      </View>
      {brewKind ? (
        <MethodBrewList
          kind={brewKind}
          api={brewApi[brewKind.id]}
          dialedIn={apis.dialedIn}
          userId={userId}
          onLog={() => router.push(`/log-brew/${brewKind.id}`)}
        />
      ) : (
        <ShotList
          shots={shots}
          // The form needs the equipment catalog, not only the history.
          canLog={!loading && catalog != null}
          hasMore={hasMore}
          refreshing={refreshing}
          loading={loading}
          loadingMore={loadingMore}
          loadMoreError={loadMoreError}
          failed={loadError != null}
          dialedIn={apis.dialedIn}
          userId={userId}
          onEndReached={loadMore}
          onLogShot={() => {
            if (!catalog) return
            clearSaveError()
            router.push('/log-shot')
          }}
        />
      )}
    </View>
  )
}

const { space } = theme

const styles = StyleSheet.create({
  tab: { flex: 1, gap: space(4) },
  method: { paddingHorizontal: space(4) },
  loadError: {
    alignItems: 'center',
    gap: space(2),
    paddingHorizontal: space(4),
  },
})
