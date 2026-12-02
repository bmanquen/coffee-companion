import { StyleSheet, View } from 'react-native'
import { theme } from './theme'
import type { ViewProps } from 'react-native'

export function Screen({ style, ...props }: ViewProps) {
  return <View style={[styles.screen, style]} {...props} />
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
})
