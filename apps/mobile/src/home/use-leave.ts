import { useFocusEffect, useNavigation } from 'expo-router'
import { useCallback, useRef } from 'react'

export function useLeaveWhenFocused() {
  const navigation = useNavigation()
  const pending = useRef<(() => void) | null>(null)
  useFocusEffect(
    useCallback(() => {
      const leave = pending.current
      pending.current = null
      leave?.()
    }, []),
  )
  return useCallback(
    (leave: () => void) => {
      if (navigation.isFocused()) leave()
      else pending.current = leave
    },
    [navigation],
  )
}
