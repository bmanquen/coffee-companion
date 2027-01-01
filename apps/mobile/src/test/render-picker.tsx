import { act } from '@testing-library/react-native'
import { Stack, router } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { useState } from 'react'
import { PickerSheet } from '../ui/fields'
import type { ComponentType, ReactElement } from 'react'

export async function renderWithPicker(
  element: ReactElement,
  {
    wrapper: Wrapper,
  }: { wrapper?: ComponentType<{ children: ReactElement }> } = {},
) {
  let show: (next: ReactElement) => void = () => {}
  function Screen() {
    const [current, setCurrent] = useState(element)
    show = setCurrent
    return Wrapper ? <Wrapper>{current}</Wrapper> : current
  }
  const view = await renderRouter(
    { _layout: () => <Stack />, index: Screen, picker: PickerSheet },
    { initialUrl: '/' },
  )
  return {
    ...view,
    rerender: async (next: ReactElement) => {
      await act(() => {
        show(next)
      })
    },
  }
}

export async function dismissPicker() {
  await act(() => {
    router.back()
  })
}
