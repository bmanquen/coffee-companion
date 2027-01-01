import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { firstMissingStep } from '@coffee-companion/brew-display'
import { BrewFilterBar } from '../../../src/brew-filters/BrewFilters'
import { BREW_SEARCH_DEBOUNCE_MS } from '../../../src/brew-filters/copy'
import { NO_BREW_FILTERS, isFiltering } from '../../../src/brew-filters/types'
import { TAB_ESPRESSO } from '../../../src/coffees/copy'
import { TRYING_AGAIN, TRY_AGAIN } from '../../../src/espresso/copy'
import { ShotList } from '../../../src/espresso/ShotList'
import {
  BrewSetupChecklist,
  openSetupStep,
  useBrewSetup,
} from '../../../src/home/brew-setup'
import { useSignedIn } from '../../../src/home/signed-in'
import {
  BREW_METHODS,
  ERROR_LOAD_BREW_FORM,
  LABEL_BREW_METHOD,
  METHOD_BREW_KINDS,
} from '../../../src/method-brew/copy'
import { MethodBrewList } from '../../../src/method-brew/MethodBrewList'
import { Button } from '../../../src/ui/button'
import { SelectField } from '../../../src/ui/fields'
import { Text } from '../../../src/ui/text'
import { theme } from '../../../src/ui/theme'
import {
  WELCOME_HEADING_ROLE,
  WELCOME_HEADING_TEST_ID,
} from '../../../src/welcome'
import type { MobileBrewMethod } from '../../../src/method-brew/copy'

export default function BrewsTab() {
  const { userId, apis, brewApi, espresso } = useSignedIn()
  const [method, setMethod] = useState<MobileBrewMethod>('espresso')
  const [brewFilters, setBrewFilters] = useState(NO_BREW_FILTERS)
  const [search, setSearch] = useState('')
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
    filters: shotFilters,
    setFilters: setShotFilters,
    equipment,
  } = espresso
  const {
    steps: setupSteps,
    ready: setupReady,
    pending: setupPending,
    failed: setupFailed,
    retrying: setupRetrying,
    retry: retrySetup,
  } = useBrewSetup(method, {
    userId,
    brewApi,
    espressoCatalog: catalog,
    espressoEquipment: equipment,
  })
  const setup = setupSteps ? (
    <BrewSetupChecklist steps={setupSteps} method={method} />
  ) : setupReady ? undefined : (
    <View />
  )
  const logOr = (log: () => void) => () => {
    const missing = setupSteps && firstMissingStep(setupSteps)
    if (missing) openSetupStep(missing, method)
    else log()
  }
  const filters = brewKind ? brewFilters : shotFilters
  const setFilters = brewKind ? setBrewFilters : setShotFilters
  const clearFilters = () => {
    setSearch('')
    setFilters(NO_BREW_FILTERS)
  }

  useEffect(() => {
    const timer = setTimeout(
      () =>
        setFilters((current) =>
          current.search === search ? current : { ...current, search },
        ),
      BREW_SEARCH_DEBOUNCE_MS,
    )
    return () => clearTimeout(timer)
  }, [search, setFilters])

  return (
    <View style={styles.tab}>
      <Text
        accessibilityRole={WELCOME_HEADING_ROLE}
        testID={WELCOME_HEADING_TEST_ID}
        variant="title"
        style={styles.title}
      >
        {TAB_ESPRESSO}
      </Text>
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
            onPress={() => {
              reload()
              if (setupFailed) retrySetup()
            }}
          />
        </View>
      ) : null}
      {setupFailed && (brewKind || !loadError) ? (
        <View style={styles.loadError}>
          <Text accessibilityRole="alert" variant="error">
            {ERROR_LOAD_BREW_FORM}
          </Text>
          <Button
            title={setupRetrying ? TRYING_AGAIN : TRY_AGAIN}
            variant="outline"
            accessibilityState={{
              disabled: setupRetrying,
              busy: setupRetrying,
            }}
            disabled={setupRetrying}
            onPress={retrySetup}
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
            if (!picked || picked.id === method) return
            setMethod(picked.id)
            setSearch('')
            setBrewFilters(NO_BREW_FILTERS)
            setShotFilters(NO_BREW_FILTERS)
          }}
        />
      </View>
      <BrewFilterBar
        method={method}
        filters={filters}
        onChange={setFilters}
        search={search}
        onSearch={setSearch}
        coffeeIds={apis.brewCoffeeIds}
        coffees={apis.coffees}
        userId={userId}
      />
      {brewKind ? (
        <MethodBrewList
          kind={brewKind}
          api={brewApi[brewKind.id]}
          dialedIn={apis.dialedIn}
          userId={userId}
          onLog={logOr(() => router.push(`/log-brew/${brewKind.id}`))}
          onOpen={(id) => router.push(`/brews/${brewKind.id}/${id}`)}
          filters={brewFilters}
          onClearFilters={clearFilters}
          setup={setup}
          canLog={!setupPending}
        />
      ) : (
        <ShotList
          shots={shots}
          // The form needs the equipment catalog, not only the history.
          canLog={!loading && catalog != null && !setupPending}
          hasMore={hasMore}
          refreshing={refreshing}
          loading={loading}
          loadingMore={loadingMore}
          loadMoreError={loadMoreError}
          failed={loadError != null}
          dialedIn={apis.dialedIn}
          userId={userId}
          filtering={isFiltering(shotFilters)}
          onClearFilters={clearFilters}
          onEndReached={loadMore}
          onOpenShot={(id) => router.push(`/brews/espresso/${id}`)}
          setup={setup}
          onLogShot={logOr(() => {
            if (!catalog) return
            clearSaveError()
            router.push('/log-shot')
          })}
        />
      )}
    </View>
  )
}

const { space } = theme

const styles = StyleSheet.create({
  tab: { flex: 1, gap: space(4) },
  title: { paddingHorizontal: space(4) },
  method: { paddingHorizontal: space(4) },
  loadError: {
    alignItems: 'center',
    gap: space(2),
    paddingHorizontal: space(4),
  },
})
