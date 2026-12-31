import {
  NAME_MAX_LENGTH,
  NAME_TOO_LONG,
  NOTES_MAX_LENGTH,
  NOTES_TOO_LONG,
} from '@coffee-companion/api/lib/text-limits'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import {
  AccessibilityInfo,
  BackHandler,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { apiErrorMessage } from '../api-error'
import { TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { ESPRESSO_EQUIPMENT_QUERY_KEY } from '../espresso/use-espresso-catalog'
import { cancelSetupCatalogReads } from '../home/brew-setup'
import { METHOD_BREW_KINDS } from '../method-brew/copy'
import { BackButton, Button } from '../ui/button'
import { Card } from '../ui/card'
import {
  ErrorBanner,
  FORM_KEYBOARD_AVOIDING,
  FORM_SCROLL_KEYBOARD,
  Field,
  SelectField,
} from '../ui/fields'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import { COFFEES_QUERY_KEY } from './CoffeeList'
import {
  ADD_COFFEE,
  ADD_ORIGIN,
  BACK_TO_COFFEES,
  COFFEE_FORM_ERROR_TEST_ID,
  COFFEE_FORM_SAVE_TEST_ID,
  COFFEE_FORM_TEST_ID,
  EDIT_COFFEE,
  ENTER_A_NAME,
  ERROR_LOAD_PICK_LISTS,
  ERROR_LOAD_REGIONS,
  ERROR_SAVE_COFFEE,
  LABEL_NAME,
  LABEL_NOTES,
  LABEL_ROASTER,
  LABEL_ROAST_LEVEL,
  REMOVE_ORIGIN,
  SAVE_COFFEE,
  SAVING_COFFEE,
  SELECT_A_ROASTER,
  SELECT_A_ROAST_LEVEL,
  SELECT_COUNTRY_FIRST,
  SELECT_PLACEHOLDER,
  originLabel,
} from './copy'
import type {
  CoffeeLookups,
  CoffeeRow,
  CoffeeSave,
  CoffeesApi,
  Lookup,
  LookupKind,
} from './types'

const LOOKUPS_QUERY_KEY = 'coffee-lookups'
const REGIONS_QUERY_KEY = 'coffee-regions'

type OriginDraft = { countryId: string; regionId: string; processId: string }
type Draft = {
  name: string
  roasterId: string
  roastLevelId: string
  notes: string
  origins: Array<OriginDraft>
}
type DraftErrors = Partial<
  Record<'name' | 'roasterId' | 'roastLevelId' | 'notes', string>
>

const emptyOrigin: OriginDraft = { countryId: '', regionId: '', processId: '' }

function draftFrom(coffee: CoffeeRow | null): Draft {
  const origins = (coffee?.origins ?? []).map((origin) => ({
    countryId: origin.countryId,
    regionId: origin.regionId ?? '',
    processId: origin.processId ?? '',
  }))
  return {
    name: coffee?.name ?? '',
    // A legacy Coffee can name another user's private lookup, which getAll
    // hides; the user picks one they can see instead.
    roasterId: (coffee?.roaster && coffee.roasterId) || '',
    roastLevelId: (coffee?.roastLevel && coffee.roastLevelId) || '',
    notes: coffee?.notes ?? '',
    origins: origins.length > 0 ? origins : [{ ...emptyOrigin }],
  }
}

// The same rules web's form applies before the server sees it.
function parseDraft(
  draft: Draft,
):
  | { ok: true; value: Omit<CoffeeSave, 'id'> }
  | { ok: false; errors: DraftErrors } {
  const errors: DraftErrors = {}
  const name = draft.name.trim()
  const notes = draft.notes.trim()
  if (!name) errors.name = ENTER_A_NAME
  else if (name.length > NAME_MAX_LENGTH) errors.name = NAME_TOO_LONG
  if (notes.length > NOTES_MAX_LENGTH) errors.notes = NOTES_TOO_LONG
  if (!draft.roasterId) errors.roasterId = SELECT_A_ROASTER
  if (!draft.roastLevelId) errors.roastLevelId = SELECT_A_ROAST_LEVEL
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    value: {
      name,
      roasterId: draft.roasterId,
      roastLevelId: draft.roastLevelId,
      notes: notes || null,
      origins: draft.origins
        .filter((origin) => origin.countryId !== '')
        .map((origin) => ({
          countryId: origin.countryId,
          regionId: origin.regionId || null,
          processId: origin.processId || null,
        })),
    },
  }
}

export function CoffeeForm({
  api,
  userId,
  coffee,
  onSaved,
  onBack,
  active = true,
  onSavingChange,
}: {
  api: CoffeesApi
  userId: string
  // null adds a new Coffee.
  coffee: CoffeeRow | null
  onSaved: () => void
  onBack: () => void
  active?: boolean
  onSavingChange?: (saving: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(() => draftFrom(coffee))
  const [errors, setErrors] = useState<DraftErrors>({})
  const lookupsKey = [LOOKUPS_QUERY_KEY, userId]
  const lookups = useQuery({
    queryKey: lookupsKey,
    queryFn: () => api.lookups(),
  })
  const save = useMutation({
    mutationFn: (input: CoffeeSave) => api.save(input),
    onSuccess: async () => {
      await cancelSetupCatalogReads(queryClient, userId)
      // The list, and the Log Shot and Log Brew Coffee pickers, must show the change.
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: [COFFEES_QUERY_KEY, userId],
        }),
        queryClient.invalidateQueries({
          queryKey: [ESPRESSO_EQUIPMENT_QUERY_KEY, userId],
          refetchType: 'all',
        }),
        ...METHOD_BREW_KINDS.map((kind) =>
          queryClient.invalidateQueries({
            queryKey: [kind.catalogKey, userId],
            refetchType: 'all',
          }),
        ),
      ])
      onSaved()
    },
  })
  const busy = save.isPending
  useEffect(() => {
    onSavingChange?.(busy)
  }, [busy, onSavingChange])

  useEffect(() => {
    if (!active) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Leaving would hide the outcome of a save that is out.
      if (!busy) onBack()
      return true
    })
    return () => sub.remove()
  }, [busy, onBack, active])

  const edit = (next: Partial<Draft>) => {
    save.reset()
    setDraft((current) => ({ ...current, ...next }))
    setErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([key]) => !(key in next)),
      ),
    )
  }
  const editOrigin = (index: number, next: Partial<OriginDraft>) =>
    edit({
      origins: draft.origins.map((origin, i) =>
        i === index ? { ...origin, ...next } : origin,
      ),
    })

  // A new name joins the cached list, so it shows as chosen at once.
  const addLookup = (kind: LookupKind) => async (name: string) => {
    const item = await api.addLookup(kind, name)
    // A read begun before the add would land without it.
    await queryClient.cancelQueries({ queryKey: lookupsKey })
    queryClient.setQueryData<CoffeeLookups>(lookupsKey, (old) =>
      old ? { ...old, [kind]: [...old[kind], item] } : old,
    )
    return item.id
  }

  const pickLists = lookups.data
  const selectsDisabled = busy || !pickLists

  return (
    <KeyboardAvoidingView behavior={FORM_KEYBOARD_AVOIDING} style={styles.fill}>
      <ScrollView
        accessibilityLabel={coffee ? EDIT_COFFEE : ADD_COFFEE}
        testID={COFFEE_FORM_TEST_ID}
        keyboardShouldPersistTaps="handled"
        {...FORM_SCROLL_KEYBOARD}
        contentContainerStyle={styles.form}
        style={styles.fill}
      >
        <BackButton
          title={BACK_TO_COFFEES}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onBack}
          style={styles.back}
        />
        <Card style={styles.card}>
          <Text accessibilityRole="header" variant="title">
            {coffee ? EDIT_COFFEE : ADD_COFFEE}
          </Text>
          {lookups.isError ? (
            <View style={styles.retry}>
              <ErrorBanner message={ERROR_LOAD_PICK_LISTS} />
              <Button
                title={lookups.isFetching ? TRYING_AGAIN : TRY_AGAIN}
                variant="outline"
                accessibilityState={{ disabled: lookups.isFetching }}
                disabled={lookups.isFetching}
                onPress={() => void lookups.refetch()}
              />
            </View>
          ) : null}
          <Field
            label={LABEL_NAME}
            value={draft.name}
            onChange={(name) => edit({ name })}
            error={errors.name}
            maxLength={NAME_MAX_LENGTH}
            disabled={busy}
          />
          <SelectField
            label={LABEL_ROASTER}
            value={draft.roasterId}
            options={pickLists?.roaster ?? []}
            placeholder={SELECT_PLACEHOLDER}
            onChange={(roasterId) => edit({ roasterId })}
            onAdd={addLookup('roaster')}
            error={errors.roasterId}
            disabled={selectsDisabled}
          />
          <SelectField
            label={LABEL_ROAST_LEVEL}
            value={draft.roastLevelId}
            options={pickLists?.roastLevel ?? []}
            placeholder={SELECT_PLACEHOLDER}
            onChange={(roastLevelId) => edit({ roastLevelId })}
            onAdd={addLookup('roastLevel')}
            error={errors.roastLevelId}
            disabled={selectsDisabled}
          />
          {draft.origins.map((origin, index) => (
            <OriginFields
              // Rows only append or drop, and a dropped row's picks go with it.
              key={index}
              n={index + 1}
              api={api}
              userId={userId}
              origin={origin}
              countries={pickLists?.country ?? []}
              otherOriginCountryIds={
                new Set(
                  draft.origins.flatMap((o, i) =>
                    i !== index && o.countryId ? [o.countryId] : [],
                  ),
                )
              }
              processes={pickLists?.process ?? []}
              disabled={selectsDisabled}
              onAddCountry={addLookup('country')}
              onAddProcess={addLookup('process')}
              onChange={(next) => editOrigin(index, next)}
              onRemove={
                draft.origins.length > 1
                  ? () =>
                      edit({
                        origins: draft.origins.filter((_, i) => i !== index),
                      })
                  : undefined
              }
            />
          ))}
          <Button
            title={ADD_ORIGIN}
            icon={{ ios: 'plus', android: 'add' }}
            variant="outline"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={() =>
              edit({ origins: [...draft.origins, { ...emptyOrigin }] })
            }
          />
          <Field
            label={LABEL_NOTES}
            value={draft.notes}
            onChange={(notes) => edit({ notes })}
            error={errors.notes}
            multiline
            maxLength={NOTES_MAX_LENGTH}
            disabled={busy}
          />
          {save.isError ? (
            <ErrorBanner
              message={apiErrorMessage(save.error, ERROR_SAVE_COFFEE)}
              testID={COFFEE_FORM_ERROR_TEST_ID}
            />
          ) : null}
          <Button
            title={busy ? SAVING_COFFEE : SAVE_COFFEE}
            size="lg"
            loading={busy}
            accessibilityState={{ disabled: busy, busy }}
            testID={COFFEE_FORM_SAVE_TEST_ID}
            onPress={() => {
              const parsed = parseDraft(draft)
              if (!parsed.ok) {
                setErrors(parsed.errors)
                // Otherwise a screen reader hears nothing when Save is refused.
                AccessibilityInfo.announceForAccessibility(
                  Object.values(parsed.errors).join('. '),
                )
                return
              }
              save.mutate(
                coffee ? { id: coffee.id, ...parsed.value } : parsed.value,
              )
            }}
          />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

function OriginFields({
  n,
  api,
  userId,
  origin,
  countries,
  otherOriginCountryIds,
  processes,
  disabled,
  onAddCountry,
  onAddProcess,
  onChange,
  onRemove,
}: {
  n: number
  api: CoffeesApi
  userId: string
  origin: OriginDraft
  countries: Array<Lookup>
  // A Coffee lists a country once.
  otherOriginCountryIds: ReadonlySet<string>
  processes: Array<Lookup>
  disabled: boolean
  onAddCountry: (name: string) => Promise<string>
  onAddProcess: (name: string) => Promise<string>
  onChange: (next: Partial<OriginDraft>) => void
  onRemove?: () => void
}) {
  const queryClient = useQueryClient()
  const { countryId } = origin
  const regionsKey = [REGIONS_QUERY_KEY, userId, countryId]
  const regions = useQuery({
    queryKey: regionsKey,
    queryFn: () => api.regions(countryId),
    enabled: countryId !== '',
  })

  return (
    <View style={styles.origin}>
      <SelectField
        label={originLabel(n, 'country')}
        value={countryId}
        options={countries}
        hidden={otherOriginCountryIds}
        placeholder={SELECT_PLACEHOLDER}
        // A region belongs to one country, so a new country clears it.
        onChange={(id) => onChange({ countryId: id, regionId: '' })}
        onAdd={onAddCountry}
        disabled={disabled}
      />
      <SelectField
        label={originLabel(n, 'region')}
        value={origin.regionId}
        options={countryId ? (regions.data ?? []) : []}
        placeholder={countryId ? SELECT_PLACEHOLDER : SELECT_COUNTRY_FIRST}
        onChange={(regionId) => onChange({ regionId })}
        // Until the list has loaded, a name may already be on it.
        onAdd={
          regions.isSuccess
            ? async (name) => {
                const item = await api.addRegion(countryId, name)
                // A read begun before the add would land without it.
                await queryClient.cancelQueries({ queryKey: regionsKey })
                queryClient.setQueryData<Array<Lookup>>(regionsKey, (old) =>
                  old ? [...old, item] : [item],
                )
                return item.id
              }
            : undefined
        }
        disabled={disabled || !countryId}
      />
      {regions.isError ? (
        <View style={styles.retry}>
          <ErrorBanner message={ERROR_LOAD_REGIONS} />
          <Button
            title={regions.isFetching ? TRYING_AGAIN : TRY_AGAIN}
            variant="outline"
            accessibilityState={{ disabled: regions.isFetching }}
            disabled={regions.isFetching}
            onPress={() => void regions.refetch()}
          />
        </View>
      ) : null}
      <SelectField
        label={originLabel(n, 'process')}
        value={origin.processId}
        options={processes}
        placeholder={SELECT_PLACEHOLDER}
        onChange={(processId) => onChange({ processId })}
        onAdd={onAddProcess}
        disabled={disabled}
      />
      {onRemove ? (
        <Button
          title={REMOVE_ORIGIN}
          variant="ghost"
          size="sm"
          accessibilityLabel={`${REMOVE_ORIGIN} ${n}`}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onRemove}
          style={styles.remove}
        />
      ) : null}
    </View>
  )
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
  retry: { alignItems: 'center', gap: theme.space(2) },
  origin: {
    gap: theme.space(2),
    padding: theme.space(3),
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
  },
  remove: { alignSelf: 'flex-start' },
})
