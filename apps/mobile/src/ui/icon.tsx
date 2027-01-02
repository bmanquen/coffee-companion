import { SymbolView } from 'expo-symbols'
import { Platform, useWindowDimensions } from 'react-native'
import type { ComponentProps } from 'react'

export type IconName = ComponentProps<typeof SymbolView>['name']

export function Icon({
  name,
  size,
  tintColor,
}: {
  name: IconName
  size: number
  tintColor?: ComponentProps<typeof SymbolView>['tintColor']
}) {
  const { fontScale } = useWindowDimensions()
  const shown = size * fontScale
  return (
    <SymbolView
      name={name}
      tintColor={tintColor}
      size={Platform.OS === 'android' ? size : shown}
      style={{
        width: shown,
        height: shown,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    />
  )
}
