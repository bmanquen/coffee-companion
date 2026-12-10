import { StyleSheet, TextInput } from 'react-native'
import { theme } from './theme'

export function SearchField({
  testID,
  label,
  value,
  onChange,
  maxLength,
}: {
  testID: string
  label: string
  value: string
  onChange: (value: string) => void
  maxLength?: number
}) {
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      placeholder={label}
      value={value}
      onChangeText={onChange}
      maxLength={maxLength}
      autoCapitalize="none"
      autoCorrect={false}
      clearButtonMode="while-editing"
      returnKeyType="search"
      placeholderTextColor={theme.colors.mutedForeground}
      style={styles.search}
    />
  )
}

const styles = StyleSheet.create({
  search: {
    ...theme.fontSize.base,
    color: theme.colors.foreground,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.input,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.space(3),
    minHeight: 44,
  },
})
