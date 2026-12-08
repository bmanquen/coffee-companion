import { fireEvent, render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StyleSheet } from 'react-native'
import { SignedInHome, renderApp } from '../test/render-app'
import { CoffeeDetail } from '../coffees/CoffeeDetail'
import { DIALED_IN, TAB_COFFEES_TEST_ID } from '../coffees/copy'
import { idleCoffeesApi } from '../coffees/types'
import { SelectField, selectSearchTestId, selectTriggerTestId } from './fields'
import { theme } from './theme'
import type { CoffeeRow } from '../coffees/types'

// WCAG 2 contrast ratio between two #rrggbb colors.
function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function colorOf(text: string) {
  return String(StyleSheet.flatten(screen.getByText(text).props.style).color)
}

// Small text needs 4.5:1 (WCAG AA); body and label text here is 14–16px.
const AA = 4.5

describe('text on themed surfaces stays readable', () => {
  it('reads the select sheet "Add" row against the sheet', async () => {
    await render(
      <SelectField
        label="Roaster"
        value=""
        options={[]}
        placeholder="Select"
        onChange={() => {}}
        onAdd={() => Promise.resolve('new-id')}
      />,
    )
    await fireEvent.press(screen.getByTestId(selectTriggerTestId('Roaster')))
    await fireEvent.changeText(
      screen.getByTestId(selectSearchTestId('Roaster')),
      'Sey',
    )

    expect(
      contrast(colorOf('Add "Sey"'), theme.colors.popover),
    ).toBeGreaterThanOrEqual(AA)
  })

  it('reads the Dialed in mark against its card', async () => {
    const coffee: CoffeeRow = {
      id: 'coffee-guji',
      name: 'Ethiopia Guji',
      notes: null,
      roasterId: null,
      roaster: null,
      roastLevelId: null,
      roastLevel: null,
      origins: [],
      varieties: [],
      isDialedIn: true,
    }
    await render(
      // No retry or cache-expiry timers, so Jest can exit after the test.
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false, gcTime: Infinity } },
          })
        }
      >
        <CoffeeDetail
          api={idleCoffeesApi}
          userId="user-ada"
          coffee={coffee}
          onBack={() => {}}
          onEdit={() => {}}
        />
      </QueryClientProvider>,
    )

    expect(
      contrast(colorOf(DIALED_IN), theme.colors.card),
    ).toBeGreaterThanOrEqual(AA)
  })

  it('gives the bottom tabs a 44pt touch target', async () => {
    await renderApp(
      <SignedInHome
        name="Ada Lovelace"
        userId="user-ada"
        onSignOut={() => {}}
      />,
    )

    const button = screen.getByTestId(TAB_COFFEES_TEST_ID)
    expect(StyleSheet.flatten(button.props.style).flex).toBe(1)
    const item = StyleSheet.flatten(button.parent?.props.style)
    expect(item.minHeight).toBeGreaterThanOrEqual(44)
  })
})
