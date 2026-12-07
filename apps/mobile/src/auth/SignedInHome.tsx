import { SHOT_IDEMPOTENCY_DELETED } from '@coffee-companion/api/lib/espresso'
import { useCallback, useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { apiErrorMessage, mayHaveCommitted } from '../api-error'
import { CoffeeDetail } from '../coffees/CoffeeDetail'
import { CoffeeForm } from '../coffees/CoffeeForm'
import { CoffeeList } from '../coffees/CoffeeList'
import {
  TAB_COFFEES,
  TAB_COFFEES_TEST_ID,
  TAB_ESPRESSO,
  TAB_ESPRESSO_TEST_ID,
} from '../coffees/copy'
import { idleCoffeesApi } from '../coffees/types'
import { TAB_EQUIPMENT, TAB_EQUIPMENT_TEST_ID } from '../equipment/copy'
import { EquipmentForm } from '../equipment/EquipmentForm'
import { EquipmentList } from '../equipment/EquipmentList'
import { idleEquipmentApi } from '../equipment/types'
import { ShotForm } from '../espresso/ShotForm'
import { ShotList } from '../espresso/ShotList'
import { TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { idleEspressoApi } from '../espresso/types'
import { useEspressoCatalog } from '../espresso/use-espresso-catalog'
import {
  BREW_METHODS,
  LABEL_BREW_METHOD,
  METHOD_BREW_KINDS,
} from '../method-brew/copy'
import { MethodBrewForm } from '../method-brew/MethodBrewForm'
import { MethodBrewList } from '../method-brew/MethodBrewList'
import { idleMethodBrewApi } from '../method-brew/types'
import { SelectField } from '../ui/fields'
import { QueryProvider } from '../query'
import { Button } from '../ui/button'
import { Screen as ScreenView } from '../ui/screen'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  SIGN_OUT_TEST_ID,
  WELCOME_A11Y_LABEL,
  WELCOME_HEADING_ROLE,
  WELCOME_HEADING_TEST_ID,
  WELCOME_SCREEN_TEST_ID,
  welcomeMessage,
} from '../welcome'
import { SIGN_OUT } from './copy'
import type { CoffeeRow, CoffeesApi } from '../coffees/types'
import type { PrefillSource } from '../espresso/ShotForm'
import type { OpenGear } from '../equipment/EquipmentList'
import type { EquipmentApi } from '../equipment/types'
import type { EspressoApi } from '../espresso/types'
import type { MobileBrewMethod } from '../method-brew/copy'
import type { MethodBrewApi } from '../method-brew/types'

type Screen = 'list' | 'form' | 'coffees' | 'equipment'

export function SignedInHome({
  name,
  userId,
  onSignOut,
  signOutError = null,
  espresso = idleEspressoApi,
  coffees = idleCoffeesApi,
  pourOver = idleMethodBrewApi,
  frenchPress = idleMethodBrewApi,
  aeroPress = idleMethodBrewApi,
  coldBrew = idleMethodBrewApi,
  equipment = idleEquipmentApi,
}: {
  name: string
  userId: string
  onSignOut: () => void
  signOutError?: string | null
  espresso?: EspressoApi
  coffees?: CoffeesApi
  pourOver?: MethodBrewApi
  frenchPress?: MethodBrewApi
  aeroPress?: MethodBrewApi
  coldBrew?: MethodBrewApi
  equipment?: EquipmentApi
}) {
  return (
    <QueryProvider>
      {/* Keyed by user, so another account never inherits a pending save,
          its draft, or its retry keys. */}
      <Home
        key={userId}
        name={name}
        userId={userId}
        onSignOut={onSignOut}
        signOutError={signOutError}
        espresso={espresso}
        coffees={coffees}
        pourOver={pourOver}
        frenchPress={frenchPress}
        aeroPress={aeroPress}
        coldBrew={coldBrew}
        equipment={equipment}
      />
    </QueryProvider>
  )
}

function Home({
  name,
  userId,
  onSignOut,
  signOutError,
  espresso,
  coffees,
  pourOver,
  frenchPress,
  aeroPress,
  coldBrew,
  equipment,
}: {
  name: string
  userId: string
  onSignOut: () => void
  signOutError: string | null
  espresso: EspressoApi
  coffees: CoffeesApi
  pourOver: MethodBrewApi
  frenchPress: MethodBrewApi
  aeroPress: MethodBrewApi
  coldBrew: MethodBrewApi
  equipment: EquipmentApi
}) {
  const [screen, setScreen] = useState<Screen>('list')
  const [method, setMethod] = useState<MobileBrewMethod>('espresso')
  const brewKind = METHOD_BREW_KINDS.find((kind) => kind.id === method)
  const brewApi = {
    pourover: pourOver,
    frenchpress: frenchPress,
    aeropress: aeroPress,
    coldbrew: coldBrew,
  }
  // The method select is hidden while the form is open, so one flag serves all.
  const [brewForm, setBrewForm] = useState(false)
  const closeBrewForm = useCallback(() => setBrewForm(false), [])
  const [brewSaving, setBrewSaving] = useState(false)
  const [openCoffee, setOpenCoffee] = useState<CoffeeRow | null>(null)
  const [coffeeSearch, setCoffeeSearch] = useState('')
  // 'new' adds a Coffee; a row edits that one.
  const [coffeeForm, setCoffeeForm] = useState<CoffeeRow | 'new' | null>(null)
  const closeCoffee = useCallback(() => setOpenCoffee(null), [])
  const closeCoffeeForm = useCallback(() => setCoffeeForm(null), [])
  const [gearForm, setGearForm] = useState<OpenGear | null>(null)
  const closeGearForm = useCallback(() => setGearForm(null), [])
  const idempotencyKeys = useRef(new Map<string, string>())
  const unresolvedSaves = useRef(new Map<string, Map<string, PrefillSource>>())
  const {
    catalog,
    shots,
    hasMore,
    refreshing,
    loading,
    loadError,
    retrying,
    busy,
    saveError,
    reload,
    loadMore,
    loadPrefill,
    save,
    clearSaveError,
    loadingMore,
    loadMoreError,
  } = useEspressoCatalog(espresso, userId)
  const methodSelect = (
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
  )

  return (
    <ScreenView
      accessibilityLabel={WELCOME_A11Y_LABEL}
      collapsable={false}
      testID={WELCOME_SCREEN_TEST_ID}
      style={styles.container}
    >
      {/* The app name, then the account. Sign Out stays left: in dev builds
          Expo's dev-tools button rests in the top-right corner and would
          take its taps. */}
      <View style={styles.top}>
        <Text
          accessibilityRole={WELCOME_HEADING_ROLE}
          testID={WELCOME_HEADING_TEST_ID}
          variant="heading"
        >
          {welcomeMessage()}
        </Text>
        <View style={styles.account}>
          <Text variant="muted" numberOfLines={1} style={styles.name}>
            {name}
          </Text>
          <Button
            testID={SIGN_OUT_TEST_ID}
            title={SIGN_OUT}
            variant="outline"
            size="sm"
            // Like Back, it would leave the form while a save is out.
            accessibilityState={{ disabled: busy || brewSaving }}
            disabled={busy || brewSaving}
            onPress={onSignOut}
          />
        </View>
      </View>
      {signOutError ? (
        <Text accessibilityRole="alert" variant="error" style={styles.inset}>
          {signOutError}
        </Text>
      ) : null}
      {loadError && screen === 'list' && method === 'espresso' ? (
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
      {screen !== 'form' &&
      !(screen === 'coffees' && coffeeForm) &&
      !(screen === 'equipment' && gearForm) &&
      !(screen === 'list' && brewKind && brewForm) ? (
        <View accessibilityRole="tablist" style={styles.tabs}>
          {(
            [
              ['list', TAB_ESPRESSO, TAB_ESPRESSO_TEST_ID],
              ['coffees', TAB_COFFEES, TAB_COFFEES_TEST_ID],
              ['equipment', TAB_EQUIPMENT, TAB_EQUIPMENT_TEST_ID],
            ] as const
          ).map(([tab, label, testID]) => (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: screen === tab }}
              testID={testID}
              style={[styles.tab, screen === tab && styles.tabSelected]}
              onPress={() => {
                setOpenCoffee(null)
                setScreen(tab)
              }}
            >
              <Text
                style={[
                  styles.tabLabel,
                  screen === tab && styles.tabLabelSelected,
                ]}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {screen === 'equipment' ? (
        gearForm ? (
          <EquipmentForm
            api={equipment}
            userId={userId}
            open={gearForm}
            onDone={closeGearForm}
            onBack={closeGearForm}
          />
        ) : (
          <EquipmentList api={equipment} userId={userId} onOpen={setGearForm} />
        )
      ) : screen === 'coffees' ? (
        coffeeForm ? (
          <CoffeeForm
            api={coffees}
            userId={userId}
            coffee={coffeeForm === 'new' ? null : coffeeForm}
            // As on web, a saved Coffee lands back on the Coffees list.
            onSaved={() => {
              setCoffeeForm(null)
              setOpenCoffee(null)
            }}
            onBack={closeCoffeeForm}
          />
        ) : openCoffee ? (
          <CoffeeDetail
            api={coffees}
            userId={userId}
            coffee={openCoffee}
            onBack={closeCoffee}
            onEdit={() => setCoffeeForm(openCoffee)}
          />
        ) : (
          <CoffeeList
            api={coffees}
            userId={userId}
            search={coffeeSearch}
            onSearch={setCoffeeSearch}
            onOpen={setOpenCoffee}
            onAdd={() => setCoffeeForm('new')}
          />
        )
      ) : screen === 'list' && brewKind ? (
        brewForm ? (
          <MethodBrewForm
            kind={brewKind}
            api={brewApi[brewKind.id]}
            userId={userId}
            onSaved={closeBrewForm}
            onBack={closeBrewForm}
            onSavingChange={setBrewSaving}
          />
        ) : (
          <>
            {methodSelect}
            <MethodBrewList
              kind={brewKind}
              api={brewApi[brewKind.id]}
              userId={userId}
              onLog={() => setBrewForm(true)}
            />
          </>
        )
      ) : screen === 'form' && catalog ? (
        <ShotForm
          catalog={catalog}
          busy={busy}
          error={saveError}
          loadPrefill={loadPrefill}
          idempotencyKeys={idempotencyKeys.current}
          unresolvedSaves={unresolvedSaves.current}
          onBack={() => {
            clearSaveError()
            setScreen('list')
          }}
          onClearError={clearSaveError}
          onSubmit={(input) => {
            const saves = unresolvedSaves.current
            const forgetKey = () => {
              const keys = idempotencyKeys.current
              for (const [draft, key] of keys) {
                if (key === input.idempotencyKey) keys.delete(draft)
              }
              saves.get(input.coffeeId)?.delete(input.idempotencyKey)
            }
            save(
              input,
              () => {
                forgetKey()
                setScreen('list')
              },
              // That shot is gone for good, so the next Log saves a new one.
              (error) => {
                if (apiErrorMessage(error, '') === SHOT_IDEMPOTENCY_DELETED) {
                  forgetKey()
                } else if (mayHaveCommitted(error)) {
                  // Its retry must replay it, so later prefills fill this.
                  const forCoffee = saves.get(input.coffeeId) ?? new Map()
                  forCoffee.delete(input.idempotencyKey)
                  forCoffee.set(input.idempotencyKey, {
                    grinderId: input.grinderId,
                    brewingDeviceId: input.brewingDeviceId,
                    roastDate: input.roastDate,
                  })
                  saves.set(input.coffeeId, forCoffee)
                }
              },
            )
          }}
        />
      ) : (
        <>
          {methodSelect}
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
            onEndReached={loadMore}
            onLogShot={() => {
              if (!catalog) return
              clearSaveError()
              setScreen('form')
            }}
          />
        </>
      )}
    </ScreenView>
  )
}

const { colors, fontSize, radius, space } = theme

const styles = StyleSheet.create({
  container: {
    paddingTop: 48,
    gap: space(4),
  },
  top: {
    gap: space(1),
    paddingHorizontal: space(4),
    paddingBottom: space(3),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
  },
  // Caps a long name, so Sign Out never reaches the right side.
  name: { flexShrink: 1, maxWidth: '50%' },
  inset: { paddingHorizontal: space(4) },
  // A segmented control: the selected tab is a card on a sand track.
  tabs: {
    flexDirection: 'row',
    marginHorizontal: space(4),
    padding: space(1),
    gap: space(1),
    borderRadius: radius.lg,
    backgroundColor: colors.muted,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: radius.md,
  },
  tabSelected: {
    backgroundColor: colors.card,
    boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
  },
  tabLabel: {
    ...fontSize.sm,
    fontWeight: '500',
    color: colors.mutedForeground,
  },
  tabLabelSelected: { color: colors.foreground },
  method: { paddingHorizontal: space(4) },
  loadError: {
    alignItems: 'center',
    gap: space(2),
    paddingHorizontal: space(4),
  },
})
