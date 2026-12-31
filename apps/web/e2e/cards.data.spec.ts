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

  test('mobile: expanded gear sits under its label with the brand on its own line', async ({
    page,
  }) => {
    await page.setViewportSize(mobile)
    await page.goto('/dashboard')
    const card = page.locator(mobileCards).first()
    await expect(card).toBeVisible()
    await waitForHydration(card)
    await card.click()
    await expect.poll(() => regionHeight(card)).toBeGreaterThan(20)

    const label = await card.getByText('Grinder', { exact: true }).boundingBox()
    const name = await card.getByText('Niche Zero', { exact: true }).boundingBox()
    const brand = await card.getByText('Niche', { exact: true }).boundingBox()
    expect(Math.abs((name?.x ?? 0) - (label?.x ?? 100))).toBeLessThan(2)
    expect(name?.y ?? 0).toBeGreaterThan(label?.y ?? Infinity)
    expect(brand?.y ?? 0).toBeGreaterThan(name?.y ?? Infinity)

    const gear = card.locator('dd').filter({ hasText: 'Niche Zero' })
    expect(await gear.innerText()).toBe('Niche Zero\nNiche')
    const color = (text: string) =>
      card.getByText(text, { exact: true }).evaluate((el) => getComputedStyle(el).color)
    expect(await color('Niche')).toBe(await color('Grinder'))
    expect(await color('Niche')).not.toBe(await color('Niche Zero'))

    const zero = await card.getByText('Niche Zero', { exact: true }).evaluate((el) => {
      const range = document.createRange()
      range.setStart(el.firstChild ?? el, 'Niche '.length)
      range.setEnd(el.firstChild ?? el, 'Niche Zero'.length)
      const rect = range.getBoundingClientRect()
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    })
    await page.mouse.dblclick(zero.x, zero.y)
    expect(await page.evaluate(() => window.getSelection()?.toString().trim() ?? '')).toBe('Zero')
    await expect(card.getByRole('button', { name: 'Details' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  for (const width of [320, 390]) {
    test(`mobile ${width}px at 200% text: gear and notes take the card's full width and long labels wrap`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/brews?method=aeropress')
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%'
      })
      const card = page.locator(mobileCards).filter({ hasText: 'Bloom 30s' })
      await expect(card).toBeVisible()
      await waitForHydration(card)
      await card.click()
      await expect.poll(() => regionHeight(card)).toBeGreaterThan(20)

      const content = await card.evaluate((cardEl) => {
        const box = cardEl.getBoundingClientRect()
        const style = getComputedStyle(cardEl)
        return {
          left: box.left + parseFloat(style.paddingLeft),
          right: box.right - parseFloat(style.paddingRight),
        }
      })
      for (const label of ['Grinder', 'Device', 'Notes']) {
        const row = card.locator('dl > div').filter({
          has: page.getByText(label, { exact: true }),
        })
        const value = row.locator('dd')
        const valueBox = await value.boundingBox()
        expect(Math.abs((valueBox?.x ?? Infinity) - content.left)).toBeLessThan(2)
        expect(Math.abs((valueBox?.x ?? 0) + (valueBox?.width ?? 0) - content.right)).toBeLessThan(2)
        expect(await value.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
      }

      const notes = card.getByText(/^Bloom 30s/)
      await notes.evaluate((el) => {
        el.append(' Superlongunbrokennotewithoutanyspacesatall')
      })
      const notesOverflow = () => notes.evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(await notesOverflow()).toBeLessThanOrEqual(0)
      await card.getByRole('button', { name: 'Show more' }).click()
      await expect(card.getByRole('button', { name: 'Show more' })).toHaveCount(0)
      expect(await notesOverflow()).toBeLessThanOrEqual(0)

      const overflow = await card
        .getByText('Grinder', { exact: true })
        .evaluate((label) => {
          label.textContent = 'Brew Environment'
          return label.scrollWidth - label.clientWidth
        })
      expect(overflow).toBeLessThanOrEqual(0)

      const outside = await card.evaluate((cardEl) => {
        const box = cardEl.getBoundingClientRect()
        const style = getComputedStyle(cardEl)
        const left = box.left + parseFloat(style.paddingLeft)
        const right = box.right - parseFloat(style.paddingRight)
        const details = [...cardEl.querySelectorAll('dl')].pop()
        return [...(details?.querySelectorAll('dt, dd') ?? [])]
          .filter((el) => {
            const edge = el.getBoundingClientRect()
            return edge.left < left - 1 || edge.right > right + 1
          })
          .map((el) => el.textContent)
      })
      expect(outside).toEqual([])
    })
  }

  test('mobile: long notes stop at four lines until Show more reveals them', async ({
    page,
  }) => {
    await page.setViewportSize(mobile)
    await page.goto('/brews?method=aeropress')
    const card = page.locator(mobileCards).filter({ hasText: 'Bloom 30s' })
    await expect(card).toBeVisible()
    await waitForHydration(card)
    await card.click()
    await expect.poll(() => regionHeight(card)).toBeGreaterThan(20)

    const notes = card.getByText(/^Bloom 30s/)
    const lineHeight = await notes.evaluate((el) =>
      parseFloat(getComputedStyle(el).lineHeight),
    )
    const clampedHeight = (await notes.boundingBox())?.height ?? Infinity
    expect(clampedHeight).toBeGreaterThan(lineHeight * 3.5)
    expect(clampedHeight).toBeLessThan(lineHeight * 4.5)

    await card.getByRole('button', { name: 'Show more' }).focus()
    await page.keyboard.press('Enter')

    await expect(card.getByRole('button', { name: 'Show more' })).toHaveCount(0)
    await expect(notes).toBeFocused()
    await expect
      .poll(async () => (await notes.boundingBox())?.height ?? 0)
      .toBeGreaterThan(lineHeight * 4.5)
    await expect(card.getByText('Sweet, round finish', { exact: false })).toBeVisible()
    await expect(card.getByRole('button', { name: 'Details' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )

    await expect(async () => {
      const bloom = await notes.evaluate((el) => {
        const text = el.firstChild
        const range = document.createRange()
        range.setStart(text ?? el, 0)
        range.setEnd(text ?? el, 'Bloom'.length)
        window.scrollBy(0, range.getBoundingClientRect().top - window.innerHeight / 3)
        const rect = range.getBoundingClientRect()
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      })
      await page.mouse.dblclick(bloom.x, bloom.y)
      expect(await page.evaluate(() => window.getSelection()?.toString().trim() ?? '')).toBe('Bloom')
    }).toPass({ timeout: 10_000 })
    await expect(card.getByRole('button', { name: 'Details' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )

    await page.evaluate(() => window.getSelection()?.removeAllRanges())
    const drag = await card.evaluate((cardEl, notesText) => {
      const nav = [...document.querySelectorAll('nav')].find(
        (el) => getComputedStyle(el).position === 'fixed',
      )
      const clearTop = nav?.getBoundingClientRect().top ?? window.innerHeight
      window.scrollBy(0, cardEl.getBoundingClientRect().bottom - (clearTop - 40))
      const text = [...cardEl.querySelectorAll('p')].find((p) =>
        p.textContent.startsWith(notesText),
      )?.firstChild
      const range = document.createRange()
      range.setStart(text ?? cardEl, 0)
      range.setEnd(text ?? cardEl, notesText.length)
      const word = range.getBoundingClientRect()
      return {
        x: word.left + word.width / 2,
        y: word.top + word.height / 2,
        bottom: cardEl.getBoundingClientRect().bottom,
      }
    }, 'Bloom')
    await page.mouse.move(drag.x - 20, drag.y)
    await page.mouse.down()
    expect(
      await card.evaluate(
        (cardEl, point) => document.elementFromPoint(point.x, point.y) === cardEl,
        { x: drag.x, y: drag.bottom - 6 },
      ),
    ).toBe(true)
    await page.mouse.move(drag.x, drag.bottom - 6)
    await page.mouse.up()
    const selected = await page.evaluate(() => window.getSelection()?.toString() ?? '')
    expect(selected).toContain('Bloom')
    expect(selected).toContain('Sweet, round finish')
    await expect(card.getByRole('button', { name: 'Details' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )

    await card.getByRole('button', { name: 'Details' }).click()
    await expect(card.getByRole('button', { name: 'Details' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  test('mobile: a short value stays beside its label', async ({ page }) => {
    await page.setViewportSize(mobile)
    await page.goto('/brews?method=aeropress')
    const card = page.locator(mobileCards).filter({ hasText: 'Bloom 30s' })
    await expect(card).toBeVisible()
    await waitForHydration(card)
    await card.click()
    await expect.poll(() => regionHeight(card)).toBeGreaterThan(20)
    const row = card.locator('dl > div').filter({
      has: page.getByText('Days off roast', { exact: true }),
    })
    const label = await row.locator('dt').boundingBox()
    const value = await row.locator('dd').boundingBox()
    expect(Math.abs((value?.y ?? Infinity) - (label?.y ?? 0))).toBeLessThan(4)
    expect(value?.x ?? 0).toBeGreaterThan((label?.x ?? Infinity) + 20)

    const shortNote = await card.evaluate((cardEl) => {
      const box = cardEl.getBoundingClientRect()
      const style = getComputedStyle(cardEl)
      const notesRow = [...cardEl.querySelectorAll('dl > div')].find(
        (el) => el.querySelector('dt')?.textContent === 'Notes',
      )
      const paragraph = notesRow?.querySelector('dd p')
      if (paragraph) paragraph.textContent = 'Short'
      const notesLabel = notesRow?.querySelector('dt')?.getBoundingClientRect()
      const notesValue = notesRow?.querySelector('dd')?.getBoundingClientRect()
      return {
        contentLeft: box.left + parseFloat(style.paddingLeft),
        contentRight: box.right - parseFloat(style.paddingRight),
        labelBottom: notesLabel?.bottom ?? Infinity,
        valueTop: notesValue?.top ?? 0,
        valueLeft: notesValue?.left ?? Infinity,
        valueRight: notesValue?.right ?? 0,
      }
    })
    expect(shortNote.valueTop).toBeGreaterThanOrEqual(shortNote.labelBottom - 1)
    expect(Math.abs(shortNote.valueLeft - shortNote.contentLeft)).toBeLessThan(2)
    expect(Math.abs(shortNote.valueRight - shortNote.contentRight)).toBeLessThan(2)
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

    const gear = region.locator('dd').filter({ hasText: 'Niche Zero' })
    expect(await gear.innerText()).toBe('Niche Zero (Niche)')
    const name = await gear.getByText('Niche Zero', { exact: true }).boundingBox()
    const brand = await gear.getByText('Niche', { exact: true }).boundingBox()
    expect(Math.abs((brand?.y ?? Infinity) - (name?.y ?? 0))).toBeLessThan(2)
    const label = await region.getByText('Grinder', { exact: true }).boundingBox()
    expect(Math.abs((name?.y ?? Infinity) - (label?.y ?? 0))).toBeLessThan(4)
    expect(name?.x ?? 0).toBeGreaterThan((label?.x ?? Infinity) + 20)
  })

  test('desktop: notes show in full with no Show more', async ({ page }) => {
    await page.setViewportSize(desktop)
    await page.goto('/brews?method=aeropress')
    const detailRow = page.locator('div.lg\\:block tbody tr').filter({ hasText: 'Bloom 30s' })
    const row = detailRow.locator('xpath=preceding-sibling::tr[1]')
    await waitForHydration(row)
    await row.click()
    await expect
      .poll(async () => (await detailRow.locator('[class*="grid-rows-"]').boundingBox())?.height ?? 0)
      .toBeGreaterThan(20)
    const notes = detailRow.getByText(/^Bloom 30s/)
    const lineHeight = await notes.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight))
    await expect
      .poll(async () => (await notes.boundingBox())?.height ?? 0)
      .toBeGreaterThan(lineHeight * 4.5)
    await expect(detailRow.getByRole('button', { name: 'Show more' })).toHaveCount(0)
  })
})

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
