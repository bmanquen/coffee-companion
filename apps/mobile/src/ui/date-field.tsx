import {
  calendarDateFromLocalDate,
  localDateFromCalendarDate,
} from '@coffee-companion/api/lib/calendar-date'
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker'
import { useEffect, useRef, useState } from 'react'
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native'
import { fieldSlug, selectTriggerA11yLabel } from './fields'
import { Text } from './text'
import { theme } from './theme'
import type { DateTimePickerChangeEvent } from '@react-native-community/datetimepicker'

const { colors, fontSize, radius, space } = theme

const CLEAR = 'Clear'
const DONE = 'Done'

export function dateTriggerTestId(label: string) {
  return `date-trigger-${fieldSlug(label)}`
}

export function dateClearTestId(label: string) {
  return `date-clear-${fieldSlug(label)}`
}

export function dateDoneTestId(label: string) {
  return `date-done-${fieldSlug(label)}`
}

export function datePickerTestId(label: string) {
  return `date-picker-${fieldSlug(label)}`
}

export const MEDIUM_DATE: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
}

export function formatCalendarDate(value: string) {
  return localDateFromCalendarDate(value).toLocaleDateString(
    undefined,
    MEDIUM_DATE,
  )
}

function pickerStart(value: string, now: Date) {
  return value && value <= calendarDateFromLocalDate(now)
    ? localDateFromCalendarDate(value)
    : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
}

export function DateField({
  label,
  value,
  placeholder,
  onChange,
  error,
  disabled = false,
}: {
  label: string
  value: string
  placeholder: string
  onChange: (value: string) => void
  error?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Date | null>(null)
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    setDraft(null)
    setOpen(false)
  }
  const locked = useRef(disabled)
  useEffect(() => {
    locked.current = disabled
    if (disabled) setOpen(false)
  }, [disabled])
  const today = new Date()
  const picked = draft ?? pickerStart(value, today)
  const shown = value ? formatCalendarDate(value) : placeholder
  const pick = (_event: DateTimePickerChangeEvent, date: Date) => {
    if (locked.current) return
    onChange(calendarDateFromLocalDate(date))
  }

  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={selectTriggerA11yLabel(label, shown)}
          accessibilityHint={error}
          accessibilityState={{ disabled, expanded: open }}
          testID={dateTriggerTestId(label)}
          disabled={disabled}
          onPress={() => {
            Keyboard.dismiss()
            const now = new Date()
            if (Platform.OS === 'android') {
              DateTimePickerAndroid.open({
                value: pickerStart(value, now),
                mode: 'date',
                maximumDate: now,
                onValueChange: pick,
              })
              return
            }
            setDraft(null)
            setOpen(!open)
          }}
          style={({ pressed }) => [
            styles.input,
            pressed ? styles.pressed : null,
            disabled ? styles.disabled : null,
          ]}
        >
          {({ pressed }) => (
            <Text style={value || pressed ? styles.value : styles.placeholder}>
              {shown}
            </Text>
          )}
        </Pressable>
        {value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${CLEAR} ${label}`}
            testID={dateClearTestId(label)}
            disabled={disabled}
            hitSlop={space(2)}
            onPress={() => {
              setOpen(false)
              onChange('')
            }}
            style={({ pressed }) => [
              styles.clear,
              pressed ? styles.pressed : null,
              disabled ? styles.disabled : null,
            ]}
          >
            <Text style={styles.value}>{CLEAR}</Text>
          </Pressable>
        ) : null}
      </View>
      {open && !disabled ? (
        <>
          <DateTimePicker
            testID={datePickerTestId(label)}
            value={picked}
            mode="date"
            display="inline"
            maximumDate={
              new Date(
                today.getFullYear(),
                today.getMonth(),
                today.getDate(),
                23,
                59,
                59,
                999,
              )
            }
            accentColor={colors.primary}
            themeVariant="light"
            onValueChange={(_event, date) => setDraft(date)}
          />
          <Pressable
            accessibilityRole="button"
            testID={dateDoneTestId(label)}
            onPress={() => {
              setOpen(false)
              onChange(
                calendarDateFromLocalDate(
                  draft ?? pickerStart(value, new Date()),
                ),
              )
            }}
            style={({ pressed }) => [
              styles.done,
              pressed ? styles.pressed : null,
            ]}
          >
            <Text style={styles.value}>{DONE}</Text>
          </Pressable>
        </>
      ) : null}
      {error ? <Text variant="error">{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { width: '100%', gap: space(1.5) },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.input,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    minHeight: 44,
    justifyContent: 'center',
  },
  clear: {
    minHeight: 44,
    paddingHorizontal: space(3),
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  done: {
    alignSelf: 'flex-end',
    minHeight: 44,
    paddingHorizontal: space(3),
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  pressed: { backgroundColor: colors.accent },
  disabled: { opacity: 0.5 },
  value: { ...fontSize.base, color: colors.foreground },
  placeholder: { ...fontSize.base, color: colors.mutedForeground },
})
