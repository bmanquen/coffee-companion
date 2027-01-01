import { NAME_MAX_LENGTH } from '@coffee-companion/api/lib/text-limits'
import { router, useFocusEffect, useNavigation } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage } from '../api-error'
import {
  closePicker,
  openPicker,
  pickerIsOpen,
  updatePicker,
  useOpenPicker,
} from './picker-session'
import { Text } from './text'
import { ACCESSIBILITY_FONT_SCALE, theme } from './theme'
import type { ComponentRef, Ref } from 'react'
import type { NativeStackNavigationProp } from 'expo-router/native-stack'
import type { ParamListBase } from 'expo-router/react-navigation'
import type { PickerSession } from './picker-session'
import type {
  KeyboardAvoidingViewProps,
  ScrollViewProps,
  TextInputProps,
} from 'react-native'

const { colors, fontSize, radius, space } = theme

const SEARCH_PLACEHOLDER = 'Search...'
const NO_RESULTS = 'No results found.'
const ADD_FAILED = 'Something went wrong. Try again.'
const ADDING = 'Adding…'
const SHEET_MAX_FONT_SCALE = 2.4

export function formKeyboardAvoiding(): KeyboardAvoidingViewProps['behavior'] {
  return Platform.OS === 'ios' ? undefined : 'padding'
}

export function formScrollKeyboard(): Pick<
  ScrollViewProps,
  'keyboardDismissMode' | 'automaticallyAdjustKeyboardInsets'
> {
  return {
    keyboardDismissMode: Platform.OS === 'ios' ? 'interactive' : 'on-drag',
    automaticallyAdjustKeyboardInsets: true,
  }
}

const NUMBER_PADS = new Set(['decimal-pad', 'number-pad', 'numeric'])

type FieldInput = ComponentRef<typeof TextInput>

export function useFieldChain<TKey extends string>(keys: Array<TKey>) {
  const inputs = useRef(new Map<TKey, FieldInput>())
  const focus = (index: number) => inputs.current.get(keys[index])?.focus()
  return (key: TKey) => {
    const index = keys.indexOf(key)
    return {
      ref: (input: FieldInput | null) => {
        if (input) inputs.current.set(key, input)
        else inputs.current.delete(key)
      },
      onNext:
        index >= 0 && index < keys.length - 1
          ? () => focus(index + 1)
          : undefined,
    }
  }
}

export function fieldSlug(label: string) {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function fieldTestId(label: string) {
  return `field-${fieldSlug(label)}`
}

export function selectTriggerTestId(label: string) {
  return `select-trigger-${fieldSlug(label)}`
}

// Only a chosen value carries it, so a wait on the id alone waits for one.
export function selectValueTestId(label: string) {
  return `select-value-${fieldSlug(label)}`
}

function selectPlaceholderTestId(label: string) {
  return `select-placeholder-${fieldSlug(label)}`
}

export function selectSheetTestId(label: string) {
  return `select-sheet-${fieldSlug(label)}`
}

export function selectSearchTestId(label: string) {
  return `select-search-${fieldSlug(label)}`
}

export function selectKeyboardTestId(label: string) {
  return `select-keyboard-${fieldSlug(label)}`
}

export function selectAddTestId(label: string) {
  return `select-add-${fieldSlug(label)}`
}

export function selectOptionTestId(id: string) {
  return `select-option-${fieldSlug(id)}`
}

export function selectTriggerA11yLabel(
  label: string,
  selectedOrPlaceholder: string,
) {
  return `${label}, ${selectedOrPlaceholder}`
}

function optionText(option: { name: string; label?: string }) {
  return option.label ?? option.name
}

export function Field({
  label,
  value,
  onChange,
  error,
  keyboardType = 'default',
  multiline = false,
  disabled = false,
  secureTextEntry = false,
  autoComplete,
  autoCapitalize,
  maxLength,
  ref,
  onNext,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  keyboardType?:
    'default' | 'decimal-pad' | 'number-pad' | 'numeric' | 'email-address'
  multiline?: boolean
  disabled?: boolean
  secureTextEntry?: boolean
  autoComplete?: TextInputProps['autoComplete']
  autoCapitalize?: TextInputProps['autoCapitalize']
  maxLength?: number
  ref?: Ref<FieldInput>
  onNext?: () => void
}) {
  const shownKeyboard =
    Platform.OS === 'ios' && NUMBER_PADS.has(keyboardType)
      ? 'numbers-and-punctuation'
      : keyboardType
  const [cursor, setCursor] = useState<'start' | 'end' | 'free'>('start')
  const tapped = useRef(false)
  const pinned = Platform.OS === 'android' && !multiline
  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        // Read after the label, so the error is heard on the control itself.
        accessibilityHint={error}
        accessibilityState={disabled ? { disabled: true } : undefined}
        testID={fieldTestId(label)}
        ref={ref}
        value={value}
        selection={
          !pinned || cursor === 'free'
            ? undefined
            : cursor === 'start'
              ? { start: 0, end: 0 }
              : { start: value.length, end: value.length }
        }
        onPressIn={
          disabled
            ? undefined
            : () => {
                tapped.current = true
              }
        }
        onTouchCancel={() => {
          tapped.current = false
        }}
        onFocus={() => {
          setCursor(tapped.current ? 'free' : 'end')
          tapped.current = false
        }}
        onBlur={() => {
          tapped.current = false
          setCursor('start')
        }}
        onSelectionChange={() => {
          if (cursor === 'end') setCursor('free')
        }}
        editable={!disabled}
        onChangeText={
          disabled
            ? undefined
            : (text) => {
                setCursor((current) => (current === 'end' ? 'free' : current))
                onChange(text)
              }
        }
        keyboardType={shownKeyboard}
        returnKeyType={multiline ? undefined : onNext ? 'next' : 'done'}
        submitBehavior={
          multiline ? undefined : onNext ? 'submit' : 'blurAndSubmit'
        }
        onSubmitEditing={multiline ? undefined : onNext}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        autoComplete={autoComplete}
        autoCapitalize={autoCapitalize}
        maxLength={
          maxLength === undefined
            ? undefined
            : Math.max(maxLength, value.length)
        }
        placeholderTextColor={colors.mutedForeground}
        style={[
          styles.input,
          styles.text,
          multiline ? styles.multiline : null,
          disabled ? styles.disabled : null,
        ]}
      />
      {error ? <Text variant="error">{error}</Text> : null}
    </View>
  )
}

export function pickerInitialDetent(fontScale: number) {
  return fontScale >= ACCESSIBILITY_FONT_SCALE ? 1 : 0
}

export function SelectField({
  label,
  value,
  options,
  placeholder,
  onChange,
  error,
  disabled = false,
  onAdd,
  hidden,
  emptyAction,
}: PickerSession & {
  placeholder: string
  error?: string
  disabled?: boolean
}) {
  const openKey = useRef<number | null>(null)
  const session: PickerSession = {
    label,
    value,
    options,
    onChange,
    onAdd,
    hidden,
    emptyAction,
  }
  useEffect(() => {
    if (openKey.current !== null) updatePicker(openKey.current, session)
  })
  useEffect(
    () => () => {
      if (openKey.current !== null) closePicker(openKey.current)
    },
    [],
  )
  const selected = options.find((option) => option.id === value)
  const selectedText = selected ? optionText(selected) : placeholder

  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={selectTriggerA11yLabel(label, selectedText)}
        accessibilityHint={error}
        accessibilityState={disabled ? { disabled: true } : undefined}
        testID={selectTriggerTestId(label)}
        disabled={disabled}
        android_ripple={{ color: colors.accent }}
        onPress={() => {
          if (disabled || pickerIsOpen()) return
          Keyboard.dismiss()
          openKey.current = openPicker(session)
          router.push('/picker')
        }}
        style={({ pressed }) => [
          styles.input,
          pressed ? styles.pressed : null,
          disabled ? styles.disabled : null,
        ]}
      >
        {({ pressed }) => (
          <Text
            testID={
              selected
                ? selectValueTestId(label)
                : selectPlaceholderTestId(label)
            }
            style={selected || pressed ? styles.value : styles.placeholder}
          >
            {selectedText}
          </Text>
        )}
      </Pressable>
      {error ? <Text variant="error">{error}</Text> : null}
    </View>
  )
}

export function PickerSheet() {
  const open = useOpenPicker()
  const { bottom } = useSafeAreaInsets()
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const addRequest = useRef(0)
  const addInFlight = useRef(false)
  const closing = useRef(false)
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>()
  const [key] = useState(() => open?.key)
  const session = open && open.key === key ? open.session : undefined
  const gone = session === undefined
  useFocusEffect(
    useCallback(() => {
      closing.current = gone
      if (gone) {
        if (router.canGoBack()) router.back()
        return
      }
      return () => {
        addRequest.current += 1
        closing.current = true
        if (key !== undefined) closePicker(key)
      }
    }, [gone, key]),
  )
  useEffect(
    () =>
      navigation.addListener('transitionStart', ({ data }) => {
        if (data.closing) closing.current = true
      }),
    [navigation],
  )
  useEffect(
    () =>
      navigation.addListener('gestureCancel', () => {
        closing.current = false
        if (key !== undefined && pickerIsOpen(key)) return
        closing.current = true
        if (router.canGoBack()) router.back()
      }),
    [navigation, key],
  )
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (session?.options ?? []).filter(
      (option) =>
        !session?.hidden?.has(option.id) &&
        optionText(option).toLowerCase().includes(needle),
    )
  }, [session, query])
  if (!session) return null
  const { label, value, options, onChange, onAdd, emptyAction } = session

  const typed = query.trim()
  const canAdd =
    onAdd != null &&
    typed !== '' &&
    !options.some(
      (option) => optionText(option).toLowerCase() === typed.toLowerCase(),
    )

  const close = () => {
    if (closing.current) return false
    closing.current = true
    addRequest.current += 1
    router.back()
    return true
  }

  const add = async () => {
    if (!onAdd || addInFlight.current) return
    addInFlight.current = true
    const request = ++addRequest.current
    setAdding(true)
    setAddError(null)
    try {
      const id = await onAdd(typed)
      if (request !== addRequest.current) return
      if (closing.current) {
        addInFlight.current = false
        setAdding(false)
        return
      }
      onChange(id)
      close()
    } catch (failure) {
      if (request !== addRequest.current) return
      addInFlight.current = false
      setAdding(false)
      setAddError(apiErrorMessage(failure, ADD_FAILED))
    }
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      accessibilityViewIsModal
      testID={selectKeyboardTestId(label)}
      style={styles.sheetScreen}
    >
      <View
        collapsable={false}
        testID={selectSheetTestId(label)}
        style={styles.sheet}
      >
        <Text accessibilityRole="header" variant="heading">
          {label}
        </Text>
        <TextInput
          accessibilityLabel={`Search ${label}`}
          testID={selectSearchTestId(label)}
          placeholder={SEARCH_PLACEHOLDER}
          maxFontSizeMultiplier={SHEET_MAX_FONT_SCALE}
          maxLength={NAME_MAX_LENGTH}
          value={query}
          onChangeText={(next) => {
            setAddError(null)
            setQuery(next)
          }}
          autoCorrect={false}
          autoCapitalize={onAdd ? 'words' : 'none'}
          placeholderTextColor={colors.mutedForeground}
          style={[styles.input, styles.text]}
        />
        {canAdd ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: adding, busy: adding }}
            testID={selectAddTestId(label)}
            disabled={adding}
            android_ripple={{ color: colors.accent }}
            onPress={() => {
              if (closing.current) return
              void add()
            }}
            style={({ pressed }) => [
              styles.option,
              pressed ? styles.pressed : null,
            ]}
          >
            {({ pressed }) => (
              <Text
                style={[styles.add, pressed ? styles.value : null]}
                maxFontSizeMultiplier={SHEET_MAX_FONT_SCALE}
                numberOfLines={2}
              >
                {adding ? ADDING : `Add "${typed}"`}
              </Text>
            )}
          </Pressable>
        ) : null}
        {addError ? <ErrorBanner message={addError} /> : null}
        <FlatList
          data={filtered}
          keyExtractor={(option) => option.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: bottom + space(4) }}
          ListEmptyComponent={
            canAdd ? undefined : emptyAction && options.length === 0 ? (
              <Pressable
                accessibilityRole="button"
                testID={selectAddTestId(label)}
                android_ripple={{ color: colors.accent }}
                onPress={() => {
                  if (close()) emptyAction.onPress()
                }}
                style={({ pressed }) => [
                  styles.option,
                  pressed ? styles.pressed : null,
                ]}
              >
                {({ pressed }) => (
                  <Text
                    style={[styles.add, pressed ? styles.value : null]}
                    maxFontSizeMultiplier={SHEET_MAX_FONT_SCALE}
                  >
                    {emptyAction.label}
                  </Text>
                )}
              </Pressable>
            ) : (
              <Text
                variant="muted"
                maxFontSizeMultiplier={SHEET_MAX_FONT_SCALE}
              >
                {NO_RESULTS}
              </Text>
            )
          }
          renderItem={({ item }) => {
            const text = optionText(item)
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={text}
                accessibilityState={{ selected: item.id === value }}
                testID={selectOptionTestId(item.id)}
                android_ripple={{ color: colors.accent }}
                onPress={() => {
                  if (closing.current) return
                  onChange(item.id)
                  close()
                }}
                style={({ pressed }) => [
                  styles.option,
                  item.id === value ? styles.optionSelected : null,
                  pressed ? styles.pressed : null,
                  item.id === value && pressed ? styles.selectedPressed : null,
                ]}
              >
                {({ pressed }) => (
                  <>
                    <Text
                      maxFontSizeMultiplier={SHEET_MAX_FONT_SCALE}
                      numberOfLines={2}
                    >
                      {item.detail ? item.name : text}
                    </Text>
                    {item.detail ? (
                      <Text
                        variant="muted"
                        style={
                          pressed || item.id === value
                            ? styles.value
                            : undefined
                        }
                        maxFontSizeMultiplier={SHEET_MAX_FONT_SCALE}
                        numberOfLines={1}
                      >
                        {item.detail}
                      </Text>
                    ) : null}
                  </>
                )}
              </Pressable>
            )
          }}
        />
      </View>
    </KeyboardAvoidingView>
  )
}

export function ErrorBanner({
  message,
  testID,
}: {
  message: string
  testID?: string
}) {
  return (
    <Text accessibilityRole="alert" testID={testID} variant="error">
      {message}
    </Text>
  )
}

const styles = StyleSheet.create({
  field: {
    width: '100%',
    gap: space(1.5),
  },
  // Web's Input: border-input rounded-md px-3, on the card surface. 44 tall
  // instead of web's 36, to meet the touch target.
  input: {
    borderWidth: 1,
    borderColor: colors.input,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    minHeight: 44,
    justifyContent: 'center',
  },
  text: {
    ...fontSize.base,
    color: colors.foreground,
  },
  multiline: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  disabled: {
    opacity: 0.5,
  },
  value: {
    color: colors.foreground,
  },
  placeholder: {
    color: colors.mutedForeground,
  },
  sheetScreen: { flex: 1, backgroundColor: colors.popover },
  sheet: {
    flex: 1,
    paddingHorizontal: space(4),
    paddingTop: space(6),
    gap: space(3),
  },
  option: {
    paddingVertical: space(3),
    paddingHorizontal: space(2),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  optionSelected: {
    backgroundColor: colors.accent,
  },
  pressed: Platform.select({
    ios: { backgroundColor: colors.accent },
    default: {},
  }),
  selectedPressed: {
    backgroundColor: colors.popover,
  },
  // Web's add row is muted text; terracotta on white is only 3.7:1.
  add: {
    color: colors.mutedForeground,
    fontWeight: '500',
  },
})
