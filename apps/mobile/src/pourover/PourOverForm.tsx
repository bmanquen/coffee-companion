import { applyCoffeePrefill } from '@coffee-companion/brew-display'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  BackHandler,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { apiErrorMessage, mayHaveCommitted } from '../api-error'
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
  TRYING_AGAIN,
  TRY_AGAIN,
} from '../espresso/copy'
import { decimalFieldText } from '../espresso/draft'
import { Button } from '../ui/button'
import { Card } from '../ui/card'
import { ErrorBanner, Field, SelectField } from '../ui/fields'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  ERROR_LOAD_POUR_OVER_FORM,
  ERROR_PREFILL_POUR_OVER,
  LABEL_BREW_MINUTES,
  LABEL_BREW_SECONDS,
  LABEL_METHOD,
  LABEL_WATER,
  LABEL_WATER_TEMP,
  LOG_POUR_OVER_HEADING,
  POUR_OVER_FORM_ERROR_TEST_ID,
  POUR_OVER_FORM_TEST_ID,
  POUR_OVER_LOG_TEST_ID,
  SAVE_MAY_HAVE_GONE_THROUGH,
  SELECT_METHOD,
} from './copy'
import { emptyPourOverDraft, parsePourOverDraft } from './draft'
import { POUR_OVER_QUERY_KEY } from './PourOverList'
import type { PrefillKeep } from '@coffee-companion/brew-display'
import type { PourOverDraft, PourOverErrors } from './draft'
import type { PourOverApi, PourOverCatalog, PourOverCreate } from './types'

export const POUR_OVER_CATALOG_QUERY_KEY = 'pour-over-catalog'

type Keep = PrefillKeep & { methodId?: boolean }

export function PourOverForm({
  api,
  userId,
  onSaved,
  onBack,
  onSavingChange,
}: {
  api: PourOverApi
  userId: string
  onSaved: () => void
  onBack: () => void
  // Lets the screen around it block leaving, such as Sign Out, while a save is out.
  onSavingChange?: (saving: boolean) => void
}) {
  const queryClient = useQueryClient()
  const catalogKey = [POUR_OVER_CATALOG_QUERY_KEY, userId]
  const catalog = useQuery({
    queryKey: catalogKey,
    queryFn: () => api.catalog(),
  })
  const [draft, setDraft] = useState<PourOverDraft>(emptyPourOverDraft)
  const [errors, setErrors] = useState<PourOverErrors>({})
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
    mutationFn: (input: PourOverCreate) => api.create(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: [POUR_OVER_QUERY_KEY, userId],
      })
      onSaved()
    },
    onError: (error) => {
      if (mayHaveCommitted(error)) {
        setUnsure(true)
        // Back must not show a list from before a brew that may be saved.
        void queryClient.invalidateQueries({
          queryKey: [POUR_OVER_QUERY_KEY, userId],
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
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Leaving would hide the outcome of a save that is out.
      if (!saving) onBack()
      return true
    })
    return () => sub.remove()
  }, [saving, onBack])

  const edit = (key: keyof PourOverDraft, value: string) => {
    save.reset()
    if (key in KEEPABLE) keep.current = { ...keep.current, [key]: true }
    const next = key === 'dose' || key === 'water' ? decimalFieldText(value) : value
    setDraft((current) => ({ ...current, [key]: next }))
    const errorKey = key === 'minutes' || key === 'seconds' ? 'brewTime' : key
    setErrors((current) => {
      if (!current[errorKey]) return current
      const rest = { ...current }
      delete rest[errorKey]
      return rest
    })
  }

  const prefill = (coffeeId: string, list: PourOverCatalog) => {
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
        const filled = {
          methodId,
          grinderId: usable?.grinderId,
          brewingDeviceId: usable?.brewingDeviceId,
          roastDate: usable?.roastDate,
        }
        setErrors((current) => {
          const rest = { ...current }
          for (const [key, value] of Object.entries(filled)) {
            if (value && !keep.current[key as keyof Keep]) {
              delete rest[key as keyof PourOverErrors]
            }
          }
          return rest
        })
      },
      () => {
        if (seq === prefillSeq.current) setPrefillFailed(true)
      },
    )
  }

  const pickCoffee = (coffeeId: string, list: PourOverCatalog) => {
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
    queryClient.setQueryData<PourOverCatalog>(catalogKey, (old) =>
      old ? { ...old, methods: [...old.methods, item] } : old,
    )
    return item.id
  }

  const log = () => {
    if (saveInFlight.current) return
    const parsed = parsePourOverDraft(draft)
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
  const fieldProps = (key: keyof PourOverDraft) => ({
    value: draft[key],
    disabled: busy,
    onChange: (value: string) => edit(key, value),
  })

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <ScrollView
        testID={POUR_OVER_FORM_TEST_ID}
        accessibilityLabel={LOG_POUR_OVER_HEADING}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.form}
        style={styles.fill}
      >
        <Button
          title={BACK}
          variant="ghost"
          size="sm"
          disabled={saving}
          onPress={onBack}
          style={styles.back}
        />
        <Card style={styles.card}>
          <Text accessibilityRole="header" variant="title">
            {LOG_POUR_OVER_HEADING}
          </Text>
          {catalog.isError ? (
            <View style={styles.retry}>
              <ErrorBanner message={ERROR_LOAD_POUR_OVER_FORM} />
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
            error={errors.coffeeId}
            disabled={busy || !list}
            onChange={(id) => list && pickCoffee(id, list)}
          />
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
          <Field
            label={LABEL_ROAST_DATE}
            error={errors.roastDate}
            {...fieldProps('roastDate')}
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
          <View style={styles.row}>
            <View style={styles.fill}>
              <Field
                label={LABEL_BREW_MINUTES}
                keyboardType="number-pad"
                error={errors.brewTime}
                {...fieldProps('minutes')}
              />
            </View>
            <View style={styles.fill}>
              <Field
                label={LABEL_BREW_SECONDS}
                keyboardType="number-pad"
                {...fieldProps('seconds')}
              />
            </View>
          </View>
          <Field
            label={LABEL_WATER_TEMP}
            keyboardType="number-pad"
            error={errors.waterTemp}
            {...fieldProps('waterTemp')}
          />
          <Field
            label={LABEL_GRIND}
            error={errors.grindSetting}
            {...fieldProps('grindSetting')}
          />
          <Field label={LABEL_NOTES} multiline {...fieldProps('notes')} />
          {prefillFailed ? (
            <ErrorBanner message={ERROR_PREFILL_POUR_OVER} />
          ) : null}
          {unsure || save.isError ? (
            <ErrorBanner
              testID={POUR_OVER_FORM_ERROR_TEST_ID}
              message={
                unsure
                  ? SAVE_MAY_HAVE_GONE_THROUGH
                  : apiErrorMessage(save.error, ERROR_SAVE_FAILED)
              }
            />
          ) : null}
          <Button
            testID={POUR_OVER_LOG_TEST_ID}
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
})
