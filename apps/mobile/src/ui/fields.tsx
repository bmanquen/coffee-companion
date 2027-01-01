import { NAME_MAX_LENGTH } from '@coffee-companion/api/lib/text-limits'
import { useMemo, useRef, useState } from 'react'
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native'
import { apiErrorMessage } from '../api-error'
import { Text } from './text'
import { ACCESSIBILITY_FONT_SCALE, theme } from './theme'
import type { ComponentRef, Ref } from 'react'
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
        editable={!disabled}
        onChangeText={disabled ? undefined : onChange}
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
}: {
  label: string
  value: string
  options: Array<{ id: string; name: string; label?: string; detail?: string }>
  placeholder: string
  onChange: (id: string) => void
  error?: string
  disabled?: boolean
  // Saves a typed name the list lacks and resolves to its new id.
  onAdd?: (name: string) => Promise<string>
  // Left off the list but still known, so their names are not added again.
  hidden?: ReadonlySet<string>
  emptyAction?: { label: string; onPress: () => void }
}) {
  const [open, setOpen] = useState(false)
  const { fontScale } = useWindowDimensions()
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  // Bumped on close, so an add that answers after it changes nothing.
  const addRequest = useRef(0)
  // A second press in the same render still sees adding as false.
  const addInFlight = useRef(false)
  const selected = options.find((option) => option.id === value)
  const selectedText = selected ? optionText(selected) : placeholder
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return options.filter(
      (option) =>
        !hidden?.has(option.id) &&
        optionText(option).toLowerCase().includes(needle),
    )
  }, [options, hidden, query])

  const typed = query.trim()
  // Names are unique per user regardless of case, so a match in any case is
  // picked rather than added again.
  const canAdd =
    onAdd != null &&
    typed !== '' &&
    !options.some(
      (option) => optionText(option).toLowerCase() === typed.toLowerCase(),
    )

  const close = () => {
    addRequest.current += 1
    addInFlight.current = false
    setAdding(false)
    setAddError(null)
    setQuery('')
    setOpen(false)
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
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={selectTriggerA11yLabel(label, selectedText)}
        accessibilityHint={error}
        accessibilityState={disabled ? { disabled: true } : undefined}
        testID={selectTriggerTestId(label)}
        disabled={disabled}
        onPress={() => {
          if (disabled) return
          Keyboard.dismiss()
          setQuery('')
          setOpen(true)
        }}
        style={[styles.input, disabled ? styles.disabled : null]}
      >
        <Text
          testID={
            selected ? selectValueTestId(label) : selectPlaceholderTestId(label)
          }
          style={selected ? styles.value : styles.placeholder}
        >
          {selectedText}
        </Text>
      </Pressable>
      {error ? <Text variant="error">{error}</Text> : null}
      {open ? (
        <Modal visible transparent animationType="slide" onRequestClose={close}>
          <KeyboardAvoidingView
            // Pads by the measured overlap, so the sheet lifts whether or not
            // Android resizes the Modal's window for the keyboard (#298).
            behavior="padding"
            accessibilityViewIsModal
            testID={selectKeyboardTestId(label)}
            style={styles.overlay}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Dismiss ${label}`}
              style={StyleSheet.absoluteFill}
              onPress={close}
            />
            <View
              collapsable={false}
              testID={selectSheetTestId(label)}
              style={[
                styles.sheet,
                fontScale >= ACCESSIBILITY_FONT_SCALE && styles.sheetTall,
              ]}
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
                  onPress={() => void add()}
                  style={styles.option}
                >
                  <Text
                    style={styles.add}
                    maxFontSizeMultiplier={SHEET_MAX_FONT_SCALE}
                    numberOfLines={2}
                  >
                    {adding ? ADDING : `Add "${typed}"`}
                  </Text>
                </Pressable>
              ) : null}
              {addError ? <ErrorBanner message={addError} /> : null}
              <FlatList
                data={filtered}
                keyExtractor={(option) => option.id}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={
                  canAdd ? undefined : emptyAction && options.length === 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      testID={selectAddTestId(label)}
                      onPress={() => {
                        close()
                        emptyAction.onPress()
                      }}
                      style={styles.option}
                    >
                      <Text
                        style={styles.add}
                        maxFontSizeMultiplier={SHEET_MAX_FONT_SCALE}
                      >
                        {emptyAction.label}
                      </Text>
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
                      onPress={() => {
                        onChange(item.id)
                        close()
                      }}
                      style={[
                        styles.option,
                        item.id === value ? styles.optionSelected : null,
                      ]}
                    >
                      <Text
                        maxFontSizeMultiplier={SHEET_MAX_FONT_SCALE}
                        numberOfLines={2}
                      >
                        {item.detail ? item.name : text}
                      </Text>
                      {item.detail ? (
                        <Text
                          variant="muted"
                          maxFontSizeMultiplier={SHEET_MAX_FONT_SCALE}
                          numberOfLines={1}
                        >
                          {item.detail}
                        </Text>
                      ) : null}
                    </Pressable>
                  )
                }}
              />
            </View>
          </KeyboardAvoidingView>
        </Modal>
      ) : null}
    </View>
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
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  sheet: {
    maxHeight: '70%',
    backgroundColor: colors.popover,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: space(4),
    paddingTop: space(4),
    paddingBottom: space(8),
    gap: space(3),
  },
  sheetTall: { maxHeight: '90%' },
  option: {
    paddingVertical: space(3),
    paddingHorizontal: space(2),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  optionSelected: {
    backgroundColor: colors.accent,
  },
  // Web's add row is muted text; terracotta on white is only 3.7:1.
  add: {
    color: colors.mutedForeground,
    fontWeight: '500',
  },
})
