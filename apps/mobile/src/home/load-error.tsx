import { StyleSheet, View } from 'react-native'
import { BACK, TRYING_AGAIN, TRY_AGAIN } from '../espresso/copy'
import { BackButton, Button } from '../ui/button'
import { Text } from '../ui/text'
import { theme } from '../ui/theme'

export function LoadError({
  message,
  retrying,
  onRetry,
  onBack,
}: {
  message: string
  retrying: boolean
  onRetry: () => void
  onBack: () => void
}) {
  return (
    <View style={styles.error}>
      <Text accessibilityRole="alert" variant="error">
        {message}
      </Text>
      <Button
        title={retrying ? TRYING_AGAIN : TRY_AGAIN}
        variant="outline"
        accessibilityState={{ disabled: retrying, busy: retrying }}
        disabled={retrying}
        onPress={onRetry}
      />
      <BackButton title={BACK} onPress={onBack} />
    </View>
  )
}

const styles = StyleSheet.create({
  error: {
    alignItems: 'center',
    gap: theme.space(2),
    padding: theme.space(4),
  },
})
