import { Text as NativeText, StyleSheet } from 'react-native'
import { theme } from './theme'
import type { TextProps } from 'react-native'

const { colors, fontSize } = theme

export const TITLE_MAX_FONT_SCALE = 1.6

export function Text({
  variant = 'body',
  style,
  ...props
}: TextProps & { variant?: keyof typeof variants }) {
  return (
    <NativeText
      style={[variants[variant], style]}
      maxFontSizeMultiplier={
        variant === 'title' || variant === 'heading'
          ? TITLE_MAX_FONT_SCALE
          : undefined
      }
      {...props}
    />
  )
}

const variants = StyleSheet.create({
  // Web's H1: text-2xl font-bold tracking-tight.
  title: {
    ...fontSize['2xl'],
    fontWeight: '700',
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  heading: { ...fontSize.lg, fontWeight: '600', color: colors.foreground },
  body: { ...fontSize.base, color: colors.foreground },
  // Web's Label: text-sm font-medium.
  label: { ...fontSize.sm, fontWeight: '500', color: colors.foreground },
  muted: { ...fontSize.sm, color: colors.mutedForeground },
  error: { ...fontSize.sm, color: colors.destructive },
})
