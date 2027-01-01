import { SymbolView } from 'expo-symbols'
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
} from 'react-native'
import { theme } from './theme'
import type { ComponentProps } from 'react'
import type { PressableProps, StyleProp, ViewStyle } from 'react-native'

type SymbolName = ComponentProps<typeof SymbolView>['name']

const { colors, fontSize, radius, space } = theme

type Variant =
  | 'default'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'destructive'
  | 'destructiveOutline'
  | 'link'

// Web's shadcn Button variants. Heights are taller than web's h-8/9/10 so
// every size meets the 44pt touch target except sm.
export function Button({
  title,
  variant = 'default',
  size = 'default',
  loading = false,
  disabled = false,
  icon,
  accessibilityState,
  style,
  ...props
}: Omit<PressableProps, 'children' | 'style'> & {
  title: string
  icon?: SymbolName
  variant?: Variant
  size?: 'sm' | 'default' | 'lg'
  loading?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const label = labels[variant]
  const { fontScale } = useWindowDimensions()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={icon ? title : undefined}
      accessibilityState={{
        ...accessibilityState,
        busy: loading || (accessibilityState?.busy ?? false),
      }}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        sizes[size],
        containers[variant],
        pressed && styles.pressed,
        pressed && pressedStyles[variant],
        (disabled || loading) && styles.disabled,
        style,
      ]}
      {...props}
    >
      {loading ? <ActivityIndicator size="small" color={label.color} /> : null}
      {icon && !loading ? (
        <SymbolView
          name={icon}
          tintColor={label.color}
          size={(size === 'sm' ? 16 : 18) * fontScale}
        />
      ) : null}
      <Text style={[styles.label, size === 'sm' && styles.labelSm, label]}>
        {title}
      </Text>
    </Pressable>
  )
}

export function BackButton(
  props: Omit<ComponentProps<typeof Button>, 'variant' | 'size' | 'icon'>,
) {
  return (
    <Button
      variant="ghost"
      size="sm"
      icon={{ ios: 'chevron.left', android: 'arrow_back' }}
      {...props}
      style={[styles.back, props.style]}
    />
  )
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
    borderRadius: radius.md,
  },
  pressed: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.5 },
  back: { minHeight: 44, gap: space(1), paddingLeft: space(2) },
  label: {
    ...fontSize.base,
    fontWeight: '500',
    flexShrink: 1,
    textAlign: 'center',
  },
  labelSm: fontSize.sm,
})

const sizes = StyleSheet.create({
  sm: { minHeight: 36, paddingHorizontal: space(3), paddingVertical: space(1) },
  default: {
    minHeight: 44,
    paddingHorizontal: space(4),
    paddingVertical: space(2),
  },
  lg: { minHeight: 48, paddingHorizontal: space(6), paddingVertical: space(2) },
})

const containers = StyleSheet.create({
  default: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.secondary },
  outline: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  ghost: {},
  destructive: { backgroundColor: colors.destructive },
  destructiveOutline: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  link: { paddingHorizontal: 0 },
})

// Web darkens on hover (bg-primary/90); a press is the phone's hover.
const pressedStyles = StyleSheet.create({
  default: { opacity: 0.9 },
  secondary: { opacity: 0.8 },
  outline: { backgroundColor: colors.accent },
  ghost: { backgroundColor: colors.accent },
  destructive: { opacity: 0.9 },
  destructiveOutline: { backgroundColor: colors.accent },
  link: { opacity: 0.7 },
})

const labels = StyleSheet.create({
  default: { color: colors.primaryForeground },
  secondary: { color: colors.secondaryForeground },
  outline: { color: colors.foreground },
  ghost: { color: colors.foreground },
  // Web's destructive button uses text-white, not --destructive-foreground.
  destructive: { color: '#ffffff' },
  destructiveOutline: { color: colors.destructive },
  link: { color: colors.primary, textDecorationLine: 'underline' },
})
