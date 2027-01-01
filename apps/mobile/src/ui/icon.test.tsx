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
  it('passes Android the unscaled size, since its glyph follows the text size, and a box scaled by the font scale', async () => {
    expect(await renderAtScale('android', 2)).toEqual({ size: 16, width: 32 })
  })

  it('passes iOS the scaled size and box, since its symbol ignores the text size', async () => {
    expect(await renderAtScale('ios', 2)).toEqual({ size: 32, width: 32 })
  })
})
