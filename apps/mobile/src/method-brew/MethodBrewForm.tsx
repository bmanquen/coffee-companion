import {
  ADD_A_COFFEE,
  applyCoffeePrefill,
} from '@coffee-companion/brew-display'
import {
  NAME_MAX_LENGTH,
  NOTES_MAX_LENGTH,
} from '@coffee-companion/api/lib/text-limits'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  BackHandler,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { apiErrorMessage, mayHaveCommitted } from '../api-error'
import { BREW_COFFEE_IDS_QUERY_KEY } from '../brew-filters/copy'
import {
  BACK,
  ERROR_SAVE_FAILED,
  LABEL_COFFEE,
  LABEL_DEVICE,
  LABEL_DOSE,
  LABEL_GRIND,
  LABEL_GRINDER,
  LABEL_NOTES,
  LABEL_ROAST_DATE,
  LOG,
  LOGGING,
  SELECT_COFFEE,
  SELECT_DEVICE,
  SELECT_GRINDER,
  SELECT_ROAST_DATE,
  TRYING_AGAIN,
  TRY_AGAIN,
} from '../espresso/copy'
import { DialedInReference } from '../dialed-in/DialedInReference'
import { decimalFieldText } from '../espresso/draft'
import { BackButton, Button } from '../ui/button'
import { Card } from '../ui/card'
import {
  ErrorBanner,
  Field,
  SelectField,
  formKeyboardAvoiding,
  formScrollKeyboard,
  useFieldChain,
} from '../ui/fields'
import { DateField } from '../ui/date-field'
import { openAddCoffee } from '../home/brew-setup'
import { Text } from '../ui/text'
import { ACCESSIBILITY_FONT_SCALE, theme } from '../ui/theme'
import {
  BREW_ENVIRONMENTS,
  ERROR_LOAD_BREW_FORM,
  ERROR_PREFILL_BREW,
  LABEL_BREW_ENVIRONMENT,
  LABEL_METHOD,
  LABEL_WATER,
  LABEL_WATER_TEMP,
  SAVE_MAY_HAVE_GONE_THROUGH,
  SELECT_BREW_ENVIRONMENT,
  SELECT_METHOD,
} from './copy'
import { emptyMethodBrewDraft, parseMethodBrewDraft } from './draft'
import type { PrefillKeep } from '@coffee-companion/brew-display'
import type { DialedInApi } from '../dialed-in/types'
import type { MethodBrewKind } from './copy'
import type { MethodBrewDraft, MethodBrewErrors } from './draft'
import type {
  MethodBrewApi,
  MethodBrewCatalog,
  MethodBrewCreate,
} from './types'

export const METHOD_BREW_SAVE_KEY = 'method-brew-save'

type Keep = PrefillKeep & { methodId?: boolean }

export function MethodBrewForm({
  kind,
  api,
  userId,
  onSaved,
  onBack,
  active = true,
  onSavingChange,
  dialedIn,
}: {
  kind: MethodBrewKind
  api: MethodBrewApi
  dialedIn: DialedInApi
  userId: string
  onSaved: () => void
  onBack: () => void
  active?: boolean
  // Lets the screen around it block leaving, such as Sign Out, while a save is out.
  onSavingChange?: (saving: boolean) => void
}) {
  const queryClient = useQueryClient()
  const { fontScale } = useWindowDimensions()
  const catalogKey = [kind.catalogKey, userId]
  const catalog = useQuery({
    queryKey: catalogKey,
    queryFn: () => api.catalog(),
  })
  const [draft, setDraft] = useState<MethodBrewDraft>(emptyMethodBrewDraft)
  const [errors, setErrors] = useState<MethodBrewErrors>({})
  const [prefillFailed, setPrefillFailed] = useState(false)
  // Fields the user chose, which a prefill must leave alone.
  const keep = useRef<Keep>({})
  // Bumped per Coffee pick, so only the latest prefill lands.
  const prefillSeq = useRef(0)
  // A second press in the same render still sees isPending as false.
  const saveInFlight = useRef(false)
  // A save whose answer was lost may have committed. With no idempotency key,
  // another Log could save it twice, so the form stays locked until it closes.
  const [unsure, setUnsure] = useState(false)

  const save = useMutation({
    mutationKey: [METHOD_BREW_SAVE_KEY],
    mutationFn: (input: MethodBrewCreate) => api.create(input),
    onSuccess: async () => {
      void queryClient.invalidateQueries({
        queryKey: [BREW_COFFEE_IDS_QUERY_KEY, userId],
      })
      await queryClient.invalidateQueries({
        queryKey: [kind.queryKey, userId],
      })
      onSaved()
    },
    onError: (error) => {
      if (mayHaveCommitted(error)) {
        setUnsure(true)
        void queryClient.invalidateQueries({
          queryKey: [BREW_COFFEE_IDS_QUERY_KEY, userId],
        })
        // Back must not show a list from before a brew that may be saved.
        void queryClient.invalidateQueries({
          queryKey: [kind.queryKey, userId],
        })
      }
      // A definite refusal saved nothing, so Log may try again.
      else saveInFlight.current = false
    },
  })
  // A saved brew has no idempotency key, so Log stays off until the form closes.
  const saving = save.isPending || save.isSuccess
  const busy = saving || unsure
  useEffect(() => {
    onSavingChange?.(saving)
  }, [saving, onSavingChange])
  useEffect(() => () => onSavingChange?.(false), [onSavingChange])

  useEffect(() => {
    if (!active) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Leaving would hide the outcome of a save that is out.
      if (!saving) onBack()
      return true
    })
    return () => sub.remove()
  }, [saving, onBack, active])

  const edit = (key: keyof MethodBrewDraft, value: string) => {
    save.reset()
    if (key in KEEPABLE) keep.current = { ...keep.current, [key]: true }
    const next =
      key === 'dose' || key === 'water' ? decimalFieldText(value) : value
    setDraft((current) => ({ ...current, [key]: next }))
    const errorKey = key === 'timeMajor' || key === 'timeMinor' ? 'time' : key
    setErrors((current) => {
      if (!current[errorKey]) return current
      const rest = { ...current }
      delete rest[errorKey]
      return rest
    })
  }

  const prefill = (coffeeId: string, list: MethodBrewCatalog) => {
    const seq = ++prefillSeq.current
    setPrefillFailed(false)
    api.latest(coffeeId).then(
      (latest) => {
        if (seq !== prefillSeq.current) return
        // Gear the user no longer has would show a blank select.
        const known = (options: Array<{ id: string }>, id: string | null) =>
          id && options.some((o) => o.id === id) ? id : null
        const usable = latest && {
          grinderId: known(list.grinders, latest.grinderId),
          brewingDeviceId: known(list.devices, latest.brewingDeviceId),
          roastDate: latest.roastDate,
        }
        const methodId = known(list.methods, latest?.methodId ?? null)
        setDraft((current) => ({
          ...applyCoffeePrefill(current, coffeeId, usable, keep.current, ''),
          methodId:
            !keep.current.methodId && methodId ? methodId : current.methodId,
        }))
        // A field the prefill filled is no longer wrong; one the user chose
        // keeps its own value, and so its own error.
        setErrors((current) => {
          const rest = { ...current }
          const kept = keep.current
          if (methodId && !kept.methodId) delete rest.methodId
          if (usable?.grinderId && !kept.grinderId) delete rest.grinderId
          if (usable?.brewingDeviceId && !kept.brewingDeviceId) {
            delete rest.brewingDeviceId
          }
          if (usable?.roastDate && !kept.roastDate) delete rest.roastDate
          return rest
        })
      },
      () => {
        if (seq === prefillSeq.current) setPrefillFailed(true)
      },
    )
  }

  const pickCoffee = (coffeeId: string, list: MethodBrewCatalog) => {
    save.reset()
    // A new Coffee brings its own roast date, as on Log Shot.
    keep.current = { ...keep.current, roastDate: false }
    setDraft((current) => ({ ...current, coffeeId, roastDate: '' }))
    setErrors((current) => {
      const rest = { ...current }
      delete rest.coffeeId
      delete rest.roastDate
      return rest
    })
    prefill(coffeeId, list)
  }

  const addMethod = async (name: string) => {
    const item = await api.addMethod(name)
    // A read begun before the add would land without it.
    await queryClient.cancelQueries({ queryKey: catalogKey })
    queryClient.setQueryData<MethodBrewCatalog>(catalogKey, (old) =>
      old ? { ...old, methods: [...old.methods, item] } : old,
    )
    return item.id
  }

  const log = () => {
    if (saveInFlight.current) return
    const parsed = parseMethodBrewDraft(draft, kind)
    if (!parsed.ok) {
      setErrors(parsed.errors)
      // Otherwise a screen reader hears nothing when Log is refused.
      AccessibilityInfo.announceForAccessibility(
        Object.values(parsed.errors).join('. '),
      )
      return
    }
    saveInFlight.current = true
    save.mutate(parsed.value)
  }

  const list = catalog.data
  const chainKeys: Array<keyof MethodBrewDraft> = [
    'dose',
    'water',
    'timeMajor',
    'timeMinor',
    'waterTemp',
    'grindSetting',
  ]
  const chain = useFieldChain(
    chainKeys.filter((key) => key !== 'waterTemp' || kind.waterTemp),
  )
  const fieldProps = (key: keyof MethodBrewDraft) => ({
    value: draft[key],
    disabled: busy,
    onChange: (value: string) => edit(key, value),
    ...chain(key),
  })

  return (
    <KeyboardAvoidingView behavior={formKeyboardAvoiding()} style={styles.fill}>
      <ScrollView
        testID={kind.formTestId}
        accessibilityLabel={kind.logHeading}
        keyboardShouldPersistTaps="handled"
        {...formScrollKeyboard()}
        contentContainerStyle={styles.form}
        style={styles.fill}
      >
        <BackButton
          title={BACK}
          disabled={saving}
          onPress={onBack}
          style={styles.back}
        />
        <Card style={styles.card}>
          <Text accessibilityRole="header" variant="title">
            {kind.logHeading}
          </Text>
          {catalog.isError ? (
            <View style={styles.retry}>
              <ErrorBanner message={ERROR_LOAD_BREW_FORM} />
              <Button
                title={catalog.isFetching ? TRYING_AGAIN : TRY_AGAIN}
                variant="outline"
                disabled={catalog.isFetching}
                onPress={() => void catalog.refetch()}
              />
            </View>
          ) : null}
          <SelectField
            label={LABEL_COFFEE}
            value={draft.coffeeId}
            options={list?.coffees ?? []}
            placeholder={SELECT_COFFEE}
            emptyAction={{ label: ADD_A_COFFEE, onPress: openAddCoffee }}
            error={errors.coffeeId}
            disabled={busy || !list}
            onChange={(id) => list && pickCoffee(id, list)}
          />
          {kind.method ? (
            <SelectField
              label={LABEL_METHOD}
              value={draft.methodId}
              options={list?.methods ?? []}
              placeholder={SELECT_METHOD}
              error={errors.methodId}
              disabled={busy || !list}
              onChange={(id) => edit('methodId', id)}
              onAdd={addMethod}
            />
          ) : null}
          <SelectField
            label={LABEL_GRINDER}
            value={draft.grinderId}
            options={list?.grinders ?? []}
            placeholder={SELECT_GRINDER}
            error={errors.grinderId}
            disabled={busy || !list}
            onChange={(id) => edit('grinderId', id)}
          />
          <SelectField
            label={LABEL_DEVICE}
            value={draft.brewingDeviceId}
            options={list?.devices ?? []}
            placeholder={SELECT_DEVICE}
            error={errors.brewingDeviceId}
            disabled={busy || !list}
            onChange={(id) => edit('brewingDeviceId', id)}
          />
          <DialedInReference
            api={dialedIn}
            userId={userId}
            method={kind.name}
            coffeeId={draft.coffeeId}
            brewingDeviceId={draft.brewingDeviceId}
          />
          <DateField
            key={draft.coffeeId}
            label={LABEL_ROAST_DATE}
            value={draft.roastDate}
            placeholder={SELECT_ROAST_DATE}
            error={errors.roastDate}
            disabled={busy}
            onChange={(value) => edit('roastDate', value)}
          />
          <Field
            label={LABEL_DOSE}
            keyboardType="decimal-pad"
            error={errors.dose}
            {...fieldProps('dose')}
          />
          <Field
            label={LABEL_WATER}
            keyboardType="decimal-pad"
            error={errors.water}
            {...fieldProps('water')}
          />
          <View style={styles.time}>
            <View
              style={[
                styles.row,
                styles.level,
                fontScale >= ACCESSIBILITY_FONT_SCALE && styles.stacked,
              ]}
            >
              <View style={styles.fill}>
                <Field
                  label={kind.labelTimeMajor}
                  keyboardType="number-pad"
                  {...fieldProps('timeMajor')}
                />
              </View>
              <View style={styles.fill}>
                <Field
                  label={kind.labelTimeMinor}
                  keyboardType="number-pad"
                  {...fieldProps('timeMinor')}
                />
              </View>
            </View>
            {errors.time ? <Text variant="error">{errors.time}</Text> : null}
          </View>
          {kind.waterTemp ? (
            <Field
              label={LABEL_WATER_TEMP}
              keyboardType="numeric"
              error={errors.waterTemp}
              {...fieldProps('waterTemp')}
            />
          ) : null}
          {kind.environment ? (
            <SelectField
              label={LABEL_BREW_ENVIRONMENT}
              value={draft.brewEnvironment}
              options={[...BREW_ENVIRONMENTS]}
              placeholder={SELECT_BREW_ENVIRONMENT}
              error={errors.brewEnvironment}
              disabled={busy}
              onChange={(id) => edit('brewEnvironment', id)}
            />
          ) : null}
          <Field
            label={LABEL_GRIND}
            error={errors.grindSetting}
            maxLength={NAME_MAX_LENGTH}
            {...fieldProps('grindSetting')}
          />
          <Field
            label={LABEL_NOTES}
            multiline
            maxLength={NOTES_MAX_LENGTH}
            {...fieldProps('notes')}
          />
          {prefillFailed ? <ErrorBanner message={ERROR_PREFILL_BREW} /> : null}
          {unsure || save.isError ? (
            <ErrorBanner
              testID={kind.formErrorTestId}
              message={
                unsure
                  ? SAVE_MAY_HAVE_GONE_THROUGH
                  : apiErrorMessage(save.error, ERROR_SAVE_FAILED)
              }
            />
          ) : null}
          <Button
            testID={kind.logTestId}
            title={saving ? LOGGING : LOG}
            size="lg"
            loading={saving}
            disabled={!list || unsure}
            onPress={log}
          />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const KEEPABLE = {
  methodId: true,
  grinderId: true,
  brewingDeviceId: true,
  roastDate: true,
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  form: {
    width: '100%',
    gap: theme.space(3),
    paddingHorizontal: theme.space(4),
    paddingBottom: theme.space(8),
  },
  back: { alignSelf: 'flex-start' },
  card: { gap: theme.space(3) },
  retry: { gap: theme.space(2) },
  row: { flexDirection: 'row', gap: theme.space(3) },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  level: { alignItems: 'flex-end' },
  time: { gap: theme.space(1.5) },
})
