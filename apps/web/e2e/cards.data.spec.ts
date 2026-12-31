import { expect, test } from '@playwright/test'
import { waitForHydration } from './helpers'
import type { Locator } from '@playwright/test'

// The expandable-card system at runtime (behaviours jsdom can't verify: CSS
// breakpoints, tap-to-expand, accordion single-open). Runs under authed-data.
//
// The mobile card stack is the `lg:hidden` container; each card is a bordered
// div. The collapsible detail is a grid-rows wrapper that is 0-height when
// collapsed, so its content is not visible until the card is expanded.
const mobile = { width: 390, height: 900 }
const desktop = { width: 1280, height: 900 }

const mobileCards = 'div.lg\\:hidden > div.rounded-lg.border'

// The collapsible detail region is a grid-rows wrapper that clips to zero height
// when collapsed. Playwright's element visibility ignores ancestor overflow
// clipping, so we measure the region's actual height instead.
const regionHeight = async (card: Locator) => {
  const box = await card.locator('[class*="grid-rows-"]').boundingBox()
  return box?.height ?? 0
}

test.describe('dashboard brew cards', () => {
  test('mobile: card shows a summary and expands its detail on tap', async ({
    page,
  }) => {
    await page.setViewportSize(mobile)
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()

    const cards = page.locator(mobileCards)
    await expect(cards.first()).toBeVisible()

    // Detail region is collapsed (zero height) until the card is tapped.
    expect(await regionHeight(cards.first())).toBeLessThan(4)
    await expect(cards.first().getByText('Grinder', { exact: false })).toBeAttached()
    await waitForHydration(cards.first())
    await cards.first().click()
    await expect
      .poll(() => regionHeight(cards.first()))
      .toBeGreaterThan(20)
  })

  test('mobile: accordion — opening a card collapses the previously open one', async ({
    page,
  }) => {
    await page.setViewportSize(mobile)
    await page.goto('/dashboard')
    const cards = page.locator(mobileCards)
    await expect(cards.first()).toBeVisible()
    test.skip((await cards.count()) < 2, 'needs at least two brews')

    await waitForHydration(cards.first())
    await cards.first().click()
    await expect.poll(() => regionHeight(cards.first())).toBeGreaterThan(20)

    await cards.nth(1).click()
    await expect.poll(() => regionHeight(cards.nth(1))).toBeGreaterThan(20)
    await expect.poll(() => regionHeight(cards.first())).toBeLessThan(4)
  })

  test('desktop: a table row expands into a detail sub-row', async ({ page }) => {
    await page.setViewportSize(desktop)
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()

    const table = page.locator('div.lg\\:block table')
    await expect(table).toBeVisible()
    // The detail sub-row is always present but collapsed to zero height until
    // its row is clicked (it animates open).
    const region = table.locator('tbody [class*="grid-rows-"]').first()
    expect((await region.boundingBox())?.height ?? 0).toBeLessThan(4)

    await waitForHydration(table.locator('tbody tr').first())
    await table.locator('tbody tr').first().click()
    await expect.poll(() => region.boundingBox().then((b) => b?.height ?? 0)).toBeGreaterThan(20)
  })
})

for (const width of [320, 390]) {
  test(`coffees page ${width}px: a collapsed card clamps a long name to two lines and its subtitle to one until expanded`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/coffees')
    const card = page.locator(mobileCards).filter({ hasText: 'Ethiopia Guji' })
    await expect(card).toBeVisible()
    await waitForHydration(card)
    const title = await card.locator('.font-medium').first().elementHandle()
    const subtitle = await card
      .getByText('Ethiopia, Guji', { exact: true })
      .elementHandle()
    const longText = ' Washed Natural Anaerobic Honey Lot 42 Superlongunbrokenvarietalname'.repeat(3)
    for (const element of [title, subtitle]) {
      await element.evaluate((el, text) => {
        el.append(text)
      }, longText)
    }
    const lines = (element: typeof title) =>
      element.evaluate((el) => {
        const style = getComputedStyle(el)
        return {
          lines: el.getBoundingClientRect().height / parseFloat(style.lineHeight),
          overflow: el.scrollWidth - el.clientWidth,
          hidden: el.scrollHeight - el.clientHeight,
        }
      })

    const collapsedTitle = await lines(title)
    const collapsedSubtitle = await lines(subtitle)
    expect(Math.round(collapsedTitle.lines)).toBe(2)
    expect(Math.round(collapsedSubtitle.lines)).toBe(1)

    await card.click()
    await expect.poll(() => regionHeight(card)).toBeGreaterThan(20)
    const expandedTitle = await lines(title)
    const expandedSubtitle = await lines(subtitle)
    expect(expandedTitle.lines).toBeGreaterThan(2.5)
    expect(expandedSubtitle.lines).toBeGreaterThan(1.5)
    expect(expandedTitle.overflow).toBeLessThanOrEqual(0)
    expect(expandedSubtitle.overflow).toBeLessThanOrEqual(0)
    expect(expandedTitle.hidden).toBeLessThanOrEqual(1)
    expect(expandedSubtitle.hidden).toBeLessThanOrEqual(1)
  })
}

for (const path of ['/brews', '/dashboard?method=espresso']) {
  test(`${path}: the roaster moves from the title to the subtitle on phones`, async ({
    page,
  }) => {
    await page.setViewportSize(mobile)
    await page.goto(path)
    await waitForHydration(page.locator(mobileCards).first())
    await page.getByRole('button', { name: 'All coffees' }).click()
    await page.getByRole('option', { name: /^Guatemala Huehuetenango/ }).click()
    const card = page
      .locator(mobileCards)
      .filter({ hasText: 'Guatemala Huehuetenango' })
      .first()
    await expect(card).toBeVisible()
    const title = card.locator('.font-medium').first()
    expect(await title.innerText()).toBe('Guatemala Huehuetenango')
    await expect(card.getByText('Sey', { exact: true })).toBeVisible()

    await waitForHydration(card)
    await card.click()
    await expect(card.getByRole('button', { name: 'Details' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(await title.innerText()).toBe('Guatemala Huehuetenango')
    await expect(card.getByText('Sey', { exact: true })).toBeVisible()

    await page.setViewportSize(desktop)
    const cell = page
      .getByRole('row')
      .filter({ hasText: 'Guatemala Huehuetenango' })
      .first()
      .getByRole('cell')
      .filter({ hasText: 'Guatemala Huehuetenango' })
    expect(await cell.innerText()).toBe('Guatemala Huehuetenango · Sey')
  })
}

test('coffees page: cards live in a panel and expand', async ({ page }) => {
  await page.setViewportSize(mobile)
  await page.goto('/coffees')
  await expect(page.getByRole('heading', { name: 'Coffees' }).first()).toBeVisible()

  const cards = page.locator(mobileCards)
  test.skip((await cards.count()) === 0, 'needs at least one coffee')

  // Process lives in the expander; the detail region is collapsed until tapped.
  await expect(cards.first().getByText('Process', { exact: false })).toBeAttached()
  expect(await regionHeight(cards.first())).toBeLessThan(4)
  await waitForHydration(cards.first())
  await cards.first().click()
  await expect.poll(() => regionHeight(cards.first())).toBeGreaterThan(20)
})
