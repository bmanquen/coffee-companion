import { Pressable, StyleSheet } from 'react-native'
import { theme } from './theme'
import type { PressableProps, StyleProp, ViewStyle } from 'react-native'

const { colors, space } = theme

// A tappable row in a list, divided by web's border color.
export function ListRow({
  style,
  ...props
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.pressed, style]}
      {...props}
    />
  )
}

const styles = StyleSheet.create({
  row: {
    gap: space(1),
    paddingVertical: space(3),
    paddingHorizontal: space(1),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  // Web's ghost hover; a press is the phone's hover.
  pressed: { backgroundColor: colors.accent },
})
