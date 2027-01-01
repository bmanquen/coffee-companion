import { act, render } from '@testing-library/react-native'
import { Dimensions, Platform } from 'react-native'
import { symbolBox } from '../test/symbol'
import { Icon } from './icon'
import type { IconName } from './icon'

const NAME: IconName = { ios: 'scope', android: 'my_location' }

async function renderAtScale(os: typeof Platform.OS, fontScale: number) {
  const platform = jest.replaceProperty(Platform, 'OS', os)
  const window = Dimensions.get('window')
  try {
    await act(() => Dimensions.set({ window: { ...window, fontScale } }))
    await render(<Icon name={NAME} size={16} />)
    return symbolBox()
  } finally {
    await act(() => Dimensions.set({ window }))
    platform.restore()
  }
}

describe('Icon', () => {
  it('lets Android scale the glyph once and grows its box to match, so large text cannot clip it', async () => {
    expect(await renderAtScale('android', 2)).toEqual({ size: 16, width: 32 })
  })

  it('scales the symbol itself on iOS, which ignores the text size', async () => {
    expect(await renderAtScale('ios', 2)).toEqual({ size: 32, width: 32 })
  })
})
