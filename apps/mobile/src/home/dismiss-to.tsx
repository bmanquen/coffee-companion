import { router, useFocusEffect } from 'expo-router'
import { useCallback } from 'react'
import type { Href } from 'expo-router'

export function DismissTo({ href }: { href: Href }) {
  useFocusEffect(
    useCallback(() => {
      router.dismissTo(href)
    }, [href]),
  )
  return null
}
