import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { theme } from '../ui/theme'
import { OPEN_BREW_HINT, OPEN_BREW_TEST_ID_PREFIX } from './copy'
import type { ReactNode } from 'react'

export function OpenBrew({
  id,
  onOpen,
  children,
}: {
  id: string
  onOpen: () => void
  children: ReactNode
}) {
  const { fontScale } = useWindowDimensions()
  return (
    <Pressable
      testID={`${OPEN_BREW_TEST_ID_PREFIX}${id}`}
      accessibilityRole="button"
      accessibilityHint={OPEN_BREW_HINT}
      onPress={onOpen}
      style={({ pressed }) => [styles.open, pressed && styles.pressed]}
    >
      <View style={styles.text}>{children}</View>
      <SymbolView
        name={{ ios: 'chevron.right', android: 'chevron_right' }}
        tintColor={theme.colors.mutedForeground}
        size={16 * fontScale}
      />
    </Pressable>
  )
}

const { colors, radius, space } = theme

const styles = StyleSheet.create({
  open: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    margin: -space(2),
    padding: space(2),
    borderRadius: radius.lg,
  },
  pressed: { backgroundColor: colors.accent },
  text: { flex: 1, gap: space(2) },
})
