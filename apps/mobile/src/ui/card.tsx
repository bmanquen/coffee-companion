import { StyleSheet, View } from 'react-native'
import { theme } from './theme'
import type { ViewProps } from 'react-native'

const { colors, radius, space } = theme

export function Card({ style, ...props }: ViewProps) {
  return <View style={[styles.card, style]} {...props} />
}

const styles = StyleSheet.create({
  // Web's Card: rounded-xl border bg-card shadow-sm.
  card: {
    gap: space(2),
    padding: space(4),
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    backgroundColor: colors.card,
    boxShadow:
      '0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px -1px rgba(0, 0, 0, 0.1)',
  },
})
