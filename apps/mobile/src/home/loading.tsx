import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { theme } from '../ui/theme'

export function Loading({ label }: { label: string }) {
  return (
    <View accessibilityLabel={label} style={styles.loading}>
      <ActivityIndicator color={theme.colors.primary} />
    </View>
  )
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
