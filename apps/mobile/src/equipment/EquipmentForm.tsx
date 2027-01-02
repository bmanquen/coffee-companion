import {
  NAME_MAX_LENGTH,
  NAME_TOO_LONG,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage } from '../api-error'
import { TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { ESPRESSO_EQUIPMENT_QUERY_KEY } from '../espresso/use-espresso-catalog'
import { cancelSetupCatalogReads } from '../home/brew-setup'
import { METHOD_BREW_KINDS } from '../method-brew/copy'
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
import { Text } from '../ui/text'
import { theme } from '../ui/theme'
import {
  BACK,
  CANCEL,
  DELETE,
  DELETING,
  ENTER_A_BRAND,
  ENTER_A_NAME,
  EQUIPMENT_CONFIRM_DELETE_TEST_ID,
  EQUIPMENT_DELETE_TEST_ID,
  EQUIPMENT_FORM_ERROR_TEST_ID,
  EQUIPMENT_FORM_TEST_ID,
  EQUIPMENT_SAVE_TEST_ID,
  ERROR_DELETE_GEAR,
  ERROR_LOAD_DEVICE_TYPES,
  ERROR_SAVE_GEAR,
  GEAR,
  LABEL_BRAND,
  LABEL_NAME,
  LABEL_TYPE,
  SAVE,
  SAVING,
  SELECT_A_TYPE,
  SELECT_PLACEHOLDER,
  deleteLabel,
  deleteWarning,
} from './copy'
import { EQUIPMENT_QUERY_KEY } from './EquipmentList'
import type { Lookup } from '../coffees/types'
import type { OpenGear } from './EquipmentList'
import type { EquipmentApi, GearKind, GearSave } from './types'

const DEVICE_TYPES_QUERY_KEY = 'device-types'
const BREW_COUNT_QUERY_KEY = 'gear-brew-count'

type Draft = { name: string; brand: string; typeId: string }
type DraftErrors = Partial<Record<keyof Draft, string>>

function draftFrom(open: OpenGear): Draft {
  if (!open.gear) return { name: '', brand: '', typeId: '' }
  return {
    name: open.gear.name,
    brand: open.gear.brand,
    typeId: open.kind === 'device' ? open.gear.typeId : '',
  }
}

function parseDraft(
  open: OpenGear,
  draft: Draft,
): { ok: true; value: GearSave } | { ok: false; errors: DraftErrors } {
  const errors: DraftErrors = {}
  const name = draft.name.trim()
  const brand = draft.brand.trim()
  if (!name) errors.name = ENTER_A_NAME
  else if (name.length > NAME_MAX_LENGTH) errors.name = NAME_TOO_LONG
  if (!brand) errors.brand = ENTER_A_BRAND
  else if (brand.length > NAME_MAX_LENGTH) errors.brand = NAME_TOO_LONG
  if (open.kind === 'device' && !draft.typeId) errors.typeId = SELECT_A_TYPE
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  const id = open.gear ? { id: open.gear.id } : {}
  return {
    ok: true,
    value:
      open.kind === 'device'
        ? { kind: 'device', ...id, name, brand, typeId: draft.typeId }
        : { kind: 'grinder', ...id, name, brand },
  }
}

export function EquipmentForm({
  api,
  userId,
  open,
  onDone,
  onBack,
  active = true,
  onSavingChange,
  typeName,
}: {
  api: EquipmentApi
  userId: string
  open: OpenGear
  typeName?: string
  onDone: () => void
  onBack: () => void
  active?: boolean
  onSavingChange?: (saving: boolean) => void
}) {
  const queryClient = useQueryClient()
  const copy = GEAR[open.kind]
  const [draft, setDraft] = useState(() => draftFrom(open))
  const [errors, setErrors] = useState<DraftErrors>({})
  const [confirming, setConfirming] = useState(false)
  const chain = useFieldChain(['name', 'brand'])
  const { bottom } = useSafeAreaInsets()
  const typesKey = [DEVICE_TYPES_QUERY_KEY, userId]
  const types = useQuery({
    queryKey: typesKey,
    queryFn: () => api.deviceTypes(),
    enabled: open.kind === 'device',
  })
  const presetTypeId =
    types.data?.find((type) => type.name === typeName)?.id ?? ''
  const shown = draft.typeId ? draft : { ...draft, typeId: presetTypeId }
  const afterChange = async () => {
    await cancelSetupCatalogReads(queryClient, userId)
    void queryClient.invalidateQueries({
      predicate: (query) => query.queryKey[0] !== BREW_COUNT_QUERY_KEY,
    })
    const joinInvalidate = { cancelRefetch: false }
    await Promise.all([
      queryClient.refetchQueries(
        { queryKey: [EQUIPMENT_QUERY_KEY, userId] },
        joinInvalidate,
      ),
      queryClient.refetchQueries(
        { queryKey: [ESPRESSO_EQUIPMENT_QUERY_KEY, userId] },
        joinInvalidate,
      ),
      ...METHOD_BREW_KINDS.map((kind) =>
        queryClient.refetchQueries(
          { queryKey: [kind.catalogKey, userId] },
          joinInvalidate,
        ),
      ),
    ])
    onDone()
  }
  const save = useMutation({
    mutationFn: (gear: GearSave) => api.save(gear),
    onSuccess: afterChange,
  })
  const remove = useMutation({
    mutationFn: ({ kind, id }: { kind: GearKind; id: string }) =>
      api.remove(kind, id),
    onSuccess: afterChange,
  })
  const busy = save.isPending || remove.isPending
  useEffect(() => {
    onSavingChange?.(busy)
  }, [busy, onSavingChange])

  useEffect(() => {
    if (!active) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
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

  const addType = async (name: string) => {
    const item = await api.addDeviceType(name)
    await queryClient.cancelQueries({ queryKey: typesKey })
    queryClient.setQueryData<Array<Lookup>>(typesKey, (old) =>
      old ? [...old, item] : [item],
    )
    return item.id
  }

  const gear = open.gear
  const heading = gear ? copy.edit : copy.add

  return (
    <KeyboardAvoidingView behavior={formKeyboardAvoiding()} style={styles.fill}>
      <ScrollView
        accessibilityLabel={heading}
        testID={EQUIPMENT_FORM_TEST_ID}
        keyboardShouldPersistTaps="handled"
        {...formScrollKeyboard()}
        contentContainerStyle={[
          styles.form,
          { paddingBottom: theme.space(8) + bottom },
        ]}
        style={styles.fill}
      >
        <BackButton
          title={BACK}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onBack}
          style={styles.back}
        />
        <Card style={styles.card}>
          <Text accessibilityRole="header" variant="title">
            {heading}
          </Text>
          <Field
            label={LABEL_NAME}
            {...chain('name')}
            value={draft.name}
            onChange={(name) => edit({ name })}
            error={errors.name}
            maxLength={NAME_MAX_LENGTH}
            disabled={busy}
          />
          <Field
            label={LABEL_BRAND}
            {...chain('brand')}
            value={draft.brand}
            onChange={(brand) => edit({ brand })}
            error={errors.brand}
            maxLength={NAME_MAX_LENGTH}
            disabled={busy}
          />
          {open.kind === 'device' ? (
            <>
              <SelectField
                label={LABEL_TYPE}
                value={shown.typeId}
                options={types.data ?? []}
                placeholder={SELECT_PLACEHOLDER}
                onChange={(typeId) => edit({ typeId })}
                onAdd={types.isSuccess ? addType : undefined}
                error={errors.typeId}
                disabled={busy || !types.data}
              />
              {types.isError ? (
                <View style={styles.retry}>
                  <ErrorBanner message={ERROR_LOAD_DEVICE_TYPES} />
                  <Button
                    title={types.isFetching ? TRYING_AGAIN : TRY_AGAIN}
                    variant="outline"
                    accessibilityState={{ disabled: types.isFetching }}
                    disabled={types.isFetching}
                    onPress={() => void types.refetch()}
                  />
                </View>
              ) : null}
            </>
          ) : null}
          {save.isError ? (
            <ErrorBanner
              message={apiErrorMessage(save.error, ERROR_SAVE_GEAR)}
              testID={EQUIPMENT_FORM_ERROR_TEST_ID}
            />
          ) : null}
          <Button
            title={save.isPending ? SAVING : SAVE}
            size="lg"
            loading={save.isPending}
            accessibilityState={{ disabled: busy, busy: save.isPending }}
            disabled={busy}
            testID={EQUIPMENT_SAVE_TEST_ID}
            onPress={() => {
              const parsed = parseDraft(open, shown)
              if (!parsed.ok) {
                setErrors(parsed.errors)
                AccessibilityInfo.announceForAccessibility(
                  Object.values(parsed.errors).join('. '),
                )
                return
              }
              save.mutate(parsed.value)
            }}
          />
        </Card>
        {gear && !confirming ? (
          <Button
            title={DELETE}
            variant="destructiveOutline"
            accessibilityLabel={`${DELETE} ${copy.noun}`}
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            testID={EQUIPMENT_DELETE_TEST_ID}
            onPress={() => {
              save.reset()
              setConfirming(true)
            }}
          />
        ) : null}
        {gear && confirming ? (
          <ConfirmDelete
            api={api}
            userId={userId}
            kind={open.kind}
            id={gear.id}
            name={gear.name}
            deleting={remove.isPending}
            error={
              remove.isError
                ? apiErrorMessage(remove.error, ERROR_DELETE_GEAR)
                : null
            }
            onCancel={() => {
              remove.reset()
              setConfirming(false)
            }}
            onDelete={() => remove.mutate({ kind: open.kind, id: gear.id })}
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

function ConfirmDelete({
  api,
  userId,
  kind,
  id,
  name,
  deleting,
  error,
  onCancel,
  onDelete,
}: {
  api: EquipmentApi
  userId: string
  kind: GearKind
  id: string
  name: string
  deleting: boolean
  error: string | null
  onCancel: () => void
  onDelete: () => void
}) {
  const query = useQuery({
    queryKey: [BREW_COUNT_QUERY_KEY, userId, kind, id],
    queryFn: () => api.brewCount(kind, id),
    refetchOnMount: 'always',
  })
  const count =
    query.isFetchedAfterMount && query.isSuccess && !query.isFetching
      ? query.data
      : undefined
  const noun = GEAR[kind].noun
  return (
    <Card style={styles.card}>
      <Text accessibilityRole="header" variant="heading">
        {`${DELETE} ${noun}`}
      </Text>
      <Text>{deleteWarning(name, count)}</Text>
      {error ? (
        <ErrorBanner message={error} testID={EQUIPMENT_FORM_ERROR_TEST_ID} />
      ) : null}
      <View style={styles.actions}>
        <Button
          title={CANCEL}
          variant="outline"
          accessibilityState={{ disabled: deleting }}
          disabled={deleting}
          onPress={onCancel}
          style={styles.action}
        />
        <Button
          title={deleting ? DELETING : deleteLabel(noun, count)}
          variant="destructive"
          loading={deleting}
          accessibilityState={{ disabled: deleting, busy: deleting }}
          testID={EQUIPMENT_CONFIRM_DELETE_TEST_ID}
          onPress={onDelete}
          style={styles.action}
        />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  form: {
    width: '100%',
    gap: theme.space(3),
    paddingHorizontal: theme.space(4),
  },
  back: { alignSelf: 'flex-start' },
  card: { gap: theme.space(3) },
  retry: { alignItems: 'center', gap: theme.space(2) },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space(2) },
  action: { flexGrow: 1 },
})
