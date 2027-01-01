import { BREW_SETUP_HEADING } from '@coffee-companion/brew-display'
import { expect, test } from '@playwright/test'
import {
  brewsMethodSelect,
  clickUntil,
  clippedInside,
  waitForHydration,
} from './helpers'
import type { Locator, Page } from '@playwright/test'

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

test.describe('phone layout at large text', () => {
  const pages: Array<{
    name: string
    path: string
    action: RegExp
    open?: (page: Page) => Promise<void>
    empty?: boolean
  }> = [
    {
      name: 'dashboard with the method picker open',
      path: '/dashboard?method=aeropress',
      action: /Log Brew/,
      open: (page: Page) =>
        clickUntil(
          page.getByRole('button', { name: /Brewing method/ }),
          page.getByRole('option', { name: /Espresso/ }),
        ),
    },
    {
      name: 'brews with the method picker open',
      path: '/brews',
      action: /Log Shot/,
      open: (page: Page) =>
        clickUntil(
          brewsMethodSelect(page),
          page.getByRole('option', { name: 'Espresso', exact: true }),
        ),
    },
    {
      name: 'aeropress brews',
      path: '/brews?method=aeropress',
      action: /Log Brew/,
    },
    ...['pourover', 'frenchpress', 'coldbrew'].map((method) => ({
      name: `empty ${method} brews`,
      path: `/brews?method=${method}`,
      action: /Log Brew/,
      empty: true,
    })),
    { name: 'coffees', path: '/coffees', action: /Add Coffee/ },
    { name: 'grinders', path: '/equipment', action: /Add Grinder/ },
    {
      name: 'brewing devices',
      path: '/equipment',
      action: /Add Brewing Device/,
      open: (page: Page) =>
        clickUntil(
          page.getByRole('tab', { name: 'Brewing Devices' }),
          page.getByRole('button', { name: /Add Brewing Device/ }),
        ),
    },
  ]
  for (const { width, textSize } of [
    { width: 390, textSize: '200%' },
    { width: 320, textSize: '200%' },
    { width: 560, textSize: '200%' },
    { width: 350, textSize: '125%' },
  ]) {
    for (const { name, path, action, open, empty } of pages) {
      test(`${name} at ${width}px and ${textSize} text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 })
        await page.goto(path)
        await expect(
          empty
            ? page.getByRole('region', { name: BREW_SETUP_HEADING })
            : page.locator(mobileCards).first(),
        ).toBeVisible()
        await page.evaluate((size) => {
          document.documentElement.style.fontSize = size
        }, textSize)
        for (const panel of await page
          .locator('main [data-slot="card"]')
          .filter({ visible: true })
          .all()) {
          expect(await clippedInside(panel)).toEqual([])
        }
        await open?.(page)
        if (path === '/equipment') {
          for (const tab of ['Grinders', 'Brewing Devices']) {
            await expect(page.getByRole('tab', { name: tab })).toBeVisible()
          }
          const selectedTab = await page
            .locator('[role="tab"][aria-selected="true"]')
            .evaluate((tab) => {
              const panel = document.querySelector('main [data-slot="card"]')
              const style = getComputedStyle(tab)
              return {
                frameless: panel
                  ? getComputedStyle(panel).borderLeftWidth === '0px'
                  : false,
                width: parseFloat(style.borderBottomWidth),
                color: style.borderBottomColor,
              }
            })
          if (selectedTab.frameless) {
            expect(selectedTab.width).toBeGreaterThan(0)
            expect(selectedTab.color).not.toMatch(/transparent|, 0\)$/)
          }
        }

        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        )
        expect(overflow, 'page scrolls sideways').toBeLessThanOrEqual(0)

        const clippedOptions = await page
          .getByRole('option')
          .evaluateAll((options) =>
            options
              .filter((option) => option.scrollWidth > option.clientWidth)
              .map((option) => option.textContent),
          )
        expect(clippedOptions, 'menu options cut off').toEqual([])
        expect(await clippedInside(page.locator('main'))).toEqual([])
        if ((await page.getByRole('option').count()) === 0) {
          for (const panel of await page
            .locator('main [data-slot="card"]')
            .filter({ visible: true })
            .all()) {
            expect(await clippedInside(panel)).toEqual([])
          }
        }
        for (const control of await page
          .locator('main')
          .locator('button, a, [role="tablist"]')
          .filter({ visible: true })
          .all()) {
          expect(await clippedInside(control)).toEqual([])
        }
        for (const option of await page.getByRole('option').all()) {
          expect(await clippedInside(option)).toEqual([])
        }

        const button = page.getByRole('button', { name: action }).first()
        const box = await button.boundingBox()
        expect(box?.x ?? -1).toBeGreaterThanOrEqual(0)
        expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(
          width,
        )
        const clippedLabel = await button.evaluate((el) =>
          Math.max(
            el.scrollWidth - el.clientWidth,
            el.scrollHeight - el.clientHeight,
          ),
        )
        expect(clippedLabel, 'button label cut off').toBeLessThanOrEqual(1)

        if (empty) return
        const title = await page
          .locator(mobileCards)
          .first()
          .locator('.font-medium')
          .first()
          .evaluate((el) => {
            const brokenWords = []
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              for (const word of (node.textContent ?? '').matchAll(/\S+/g)) {
                const range = document.createRange()
                range.setStart(node, word.index)
                range.setEnd(node, word.index + word[0].length)
                if (range.getClientRects().length > 1) brokenWords.push(word[0])
              }
            }
            return {
              text: el.textContent,
              brokenWords,
              ems:
                el.getBoundingClientRect().width /
                parseFloat(getComputedStyle(el).fontSize),
            }
          })
        expect(title.text).toMatch(/\S\s+\S/)
        expect(title.brokenWords).toEqual([])
        expect(title.ems, 'card name squeezed').toBeGreaterThanOrEqual(5)
      })
    }
  }

  for (const width of [320, 390, 1440]) {
    for (const { path, trigger, action } of [
      {
        path: '/dashboard?method=aeropress',
        trigger: (page: Page) =>
          page.getByRole('button', { name: /Brewing method/ }),
        action: /Log Brew/,
      },
      { path: '/brews', trigger: brewsMethodSelect, action: /Log Shot/ },
      ...['aeropress', 'pourover', 'frenchpress', 'coldbrew'].map((method) => ({
        path: `/brews?method=${method}`,
        trigger: brewsMethodSelect,
        action: /Log Brew/,
      })),
    ]) {
      test(`${path} keeps its log button beside the method picker at ${width}px and normal text`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 844 })
        await page.goto(path)
        const picker = trigger(page)
        await expect(picker).toBeVisible()
        const button = page
          .getByRole('button', { name: action })
          .filter({ visible: true })
          .first()
        await expect(async () => {
          const pickerBox = await picker.boundingBox()
          const actionBox = await button.boundingBox()
          expect(actionBox).not.toBeNull()
          expect(actionBox?.x ?? 0).toBeGreaterThanOrEqual(
            (pickerBox?.x ?? Infinity) + (pickerBox?.width ?? 0),
          )
          expect(actionBox?.y ?? Infinity).toBeLessThan(
            (pickerBox?.y ?? 0) + (pickerBox?.height ?? 0),
          )
          expect(pickerBox?.y ?? Infinity).toBeLessThan(
            (actionBox?.y ?? 0) + (actionBox?.height ?? 0),
          )
          expect(
            Math.abs(
              (pickerBox?.height ?? 0) - (actionBox?.height ?? Infinity),
            ),
          ).toBeLessThanOrEqual(0.5)
          if (width === 1440) {
            expect(pickerBox?.width ?? 0).toBeGreaterThanOrEqual(287)
            expect(pickerBox?.width ?? Infinity).toBeLessThanOrEqual(289)
          } else {
            const gap =
              (actionBox?.x ?? Infinity) -
              (pickerBox?.x ?? 0) -
              (pickerBox?.width ?? 0)
            expect(gap).toBeGreaterThanOrEqual(11)
            expect(gap).toBeLessThanOrEqual(13)
          }
        }).toPass({ timeout: 10_000 })
      })
    }
  }

  const dashboardPicker = (page: Page) =>
    page.getByRole('button', { name: /Brewing method/ })
  for (const { path, trigger, width } of [
    {
      path: '/dashboard?method=aeropress',
      trigger: dashboardPicker,
      width: 320,
    },
    {
      path: '/brews?method=frenchpress',
      trigger: brewsMethodSelect,
      width: 320,
    },
    {
      path: '/dashboard?method=frenchpress',
      trigger: dashboardPicker,
      width: 560,
    },
    {
      path: '/brews?method=frenchpress',
      trigger: brewsMethodSelect,
      width: 560,
    },
  ]) {
    test(`${path} grows its method picker around a wrapped method name at ${width}px and 200% text`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(path)
      const picker = trigger(page)
      await expect(picker).toBeVisible()
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%'
      })
      const lines = await picker.evaluate((el) => {
        const label = el.querySelector('span')
        if (!label) return 0
        label.textContent = 'French Press Cold Brew Pour Over'
        return (
          label.getBoundingClientRect().height /
          parseFloat(getComputedStyle(label).lineHeight)
        )
      })
      expect(lines).toBeGreaterThan(1.5)
      expect(await clippedInside(picker)).toEqual([])
      expect(await clippedInside(page.locator('main'))).toEqual([])
    })
  }

  for (const { width, gear, add: addName } of [320, 390].flatMap((size) => [
    { width: size, gear: 'Brewing Devices', add: /Add Brewing Device/ },
    { width: size, gear: 'Grinders', add: /Add Grinder/ },
  ])) {
    test(`${gear} header keeps Add beside its heading at ${width}px and normal text`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/equipment')
      const heading = page.getByRole('heading', { name: gear })
      await clickUntil(page.getByRole('tab', { name: gear }), heading)
      const add = page.getByRole('button', { name: addName })

      const grindersTab = await page
        .getByRole('tab', { name: 'Grinders' })
        .boundingBox()
      const devicesTab = await page
        .getByRole('tab', { name: 'Brewing Devices' })
        .boundingBox()
      expect(grindersTab).not.toBeNull()
      expect(devicesTab).not.toBeNull()
      if (!grindersTab || !devicesTab) return
      expect(devicesTab.x).toBeGreaterThanOrEqual(
        grindersTab.x + grindersTab.width - 1,
      )
      expect(devicesTab.y).toBeLessThan(grindersTab.y + grindersTab.height)
      expect(grindersTab.y).toBeLessThan(devicesTab.y + devicesTab.height)

      const headingBox = await heading.boundingBox()
      const addBox = await add.boundingBox()
      expect(addBox?.x ?? 0).toBeGreaterThanOrEqual(
        (headingBox?.x ?? Infinity) + (headingBox?.width ?? 0) - 1,
      )
      expect(addBox?.y ?? Infinity).toBeLessThan(
        (headingBox?.y ?? 0) + (headingBox?.height ?? 0),
      )
      expect(headingBox?.y ?? Infinity).toBeLessThan(
        (addBox?.y ?? 0) + (addBox?.height ?? 0),
      )
    })
  }

  for (const { width, textSize } of [
    { width: 350, textSize: '125%' },
    { width: 320, textSize: '112.5%' },
    { width: 360, textSize: '125%' },
  ]) {
    test(`a dialed-in card keeps a CJK name readable at ${width}px and ${textSize} text`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/brews?method=aeropress')
      const dialedIn = page.getByRole('button', {
        name: 'Dialed in Ethiopia Guji — clear',
      })
      const cards = page.locator(mobileCards).filter({ has: dialedIn })
      await expect(cards.first()).toBeVisible()
      const titles = cards
        .locator('.font-medium')
        .filter({ hasText: /^Ethiopia Guji$/ })
      await expect(titles.first()).toBeVisible()
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = size
      }, textSize)

      const widths = await titles.evaluateAll((elements) =>
        elements.map((el) => {
          el.textContent = '埃塞俄比亚耶加雪菲'
          return (
            el.getBoundingClientRect().width /
            parseFloat(getComputedStyle(el).fontSize)
          )
        }),
      )
      expect(widths.length).toBeGreaterThan(0)
      for (const ems of widths) expect(ems).toBeGreaterThanOrEqual(4)
    })
  }

  for (const { width, textSize } of [
    { width: 320, textSize: '100%' },
    { width: 390, textSize: '100%' },
    { width: 320, textSize: '112.5%' },
    { width: 360, textSize: '125%' },
    { width: 390, textSize: '137.5%' },
    { width: 360, textSize: '112.5%' },
    { width: 430, textSize: '150%' },
    { width: 320, textSize: '200%' },
  ]) {
    test(`a dialed-in card's name never breaks mid-word at ${width}px and ${textSize} text`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/brews?method=aeropress')
      const dialedIn = page.getByRole('button', {
        name: 'Dialed in Ethiopia Guji — clear',
      })
      const cards = page.locator(mobileCards).filter({ has: dialedIn })
      await expect(cards.first()).toBeVisible()
      const titles = cards
        .locator('.font-medium')
        .filter({ hasText: /^Ethiopia Guji$/ })
      await expect(titles.first()).toBeVisible()
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = size
      }, textSize)

      if (textSize === '100%') {
        const besideTitle = await cards.evaluateAll((elements) =>
          elements.map((card) => {
            const title = card.querySelector('.font-medium')?.getBoundingClientRect()
            const toggle = card
              .querySelector('button[aria-label^="Dialed in"]')
              ?.getBoundingClientRect()
            const details = card
              .querySelector('button[aria-label="Details"]')
              ?.getBoundingClientRect()
            return Boolean(
              title &&
                toggle &&
                details &&
                toggle.left >= title.right - 1 &&
                toggle.top < title.bottom &&
                title.top < toggle.bottom &&
                details.left >= toggle.right - 1 &&
                details.top < toggle.bottom &&
                toggle.top < details.bottom,
            )
          }),
        )
        expect(besideTitle.length).toBeGreaterThan(0)
        for (const beside of besideTitle) expect(beside).toBe(true)
      }

      const layouts = await titles.evaluateAll((elements) =>
        elements.map((el) => {
          el.append(' Yirgacheffe')
          const brokenWords = []
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = node.textContent ?? ''
            for (const word of text.matchAll(/\S+/g)) {
              const range = document.createRange()
              range.setStart(node, word.index)
              range.setEnd(node, word.index + word[0].length)
              if (range.getClientRects().length > 1) brokenWords.push(word[0])
            }
          }
          return {
            brokenWords,
            clipped: Math.max(
              el.scrollWidth - el.clientWidth,
              el.scrollHeight - el.clientHeight,
            ),
            lines:
              el.getBoundingClientRect().height /
              parseFloat(getComputedStyle(el).lineHeight),
          }
        }),
      )
      expect(layouts.length).toBeGreaterThan(0)
      for (const { brokenWords, clipped, lines } of layouts) {
        expect(brokenWords).toEqual([])
        expect(clipped).toBeLessThanOrEqual(1)
        expect(lines).toBeLessThan(3.5)
      }

      const placements = await cards.evaluateAll((elements) =>
        elements.map((card) => {
          const box = card.getBoundingClientRect()
          return ['button[aria-label^="Dialed in"]', 'button[aria-label="Details"]'].map(
            (selector) => {
              const control = card.querySelector(selector)
              const edge = control?.getBoundingClientRect()
              return Boolean(
                edge &&
                  edge.width > 0 &&
                  edge.left >= box.left &&
                  edge.right <= box.right,
              )
            },
          )
        }),
      )
      expect(placements.length).toBeGreaterThan(0)
      for (const inside of placements) expect(inside).toEqual([true, true])
      for (const card of await cards.all()) {
        expect(await clippedInside(card)).toEqual([])
        const label = card
          .locator('button[aria-label^="Dialed in"]')
          .getByText('Dialed-in', { exact: true })
        await expect(label).toBeVisible()
        const inside = await label.evaluate((el) => {
          const box = el.getBoundingClientRect()
          const toggle = el.closest('button')?.getBoundingClientRect()
          return Boolean(
            toggle &&
              box.width > 1 &&
              box.height > 1 &&
              box.left >= toggle.left - 1 &&
              box.right <= toggle.right + 1 &&
              box.top >= toggle.top - 1 &&
              box.bottom <= toggle.bottom + 1,
          )
        })
        expect(inside, 'Dialed-in label hidden or outside its toggle').toBe(
          true,
        )
        const chevron = card.locator('button[aria-label="Details"] svg')
        await expect(chevron).toBeVisible()
        const chevronBox = await chevron.boundingBox()
        expect(chevronBox?.width ?? 0).toBeGreaterThan(1)
        expect(chevronBox?.height ?? 0).toBeGreaterThan(1)
      }
    })
  }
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
    const roaster = card.getByText('Sey', { exact: true })
    const colorOf = (el: Element) => getComputedStyle(el).color
    const muted = await page.evaluate(() => {
      const probe = document.createElement('span')
      probe.className = 'text-muted-foreground'
      document.body.append(probe)
      const color = getComputedStyle(probe).color
      probe.remove()
      return color
    })
    for (const size of [{ width: 834, height: 900 }, mobile]) {
      await page.setViewportSize(size)
      await expect(card).toBeVisible()
      expect(await title.innerText(), `${size.width}px title`).toBe(
        'Guatemala Huehuetenango',
      )
      await expect(roaster).toBeVisible()
      const titleBox = await title.boundingBox()
      const roasterBox = await roaster.boundingBox()
      expect(roasterBox?.y ?? 0).toBeGreaterThanOrEqual(
        (titleBox?.y ?? Infinity) + (titleBox?.height ?? 0) - 1,
      )
      const roasterColor = await roaster.evaluate(colorOf)
      expect(roasterColor).not.toBe(await title.evaluate(colorOf))
      expect(roasterColor).toBe(muted)
    }

    await waitForHydration(card)
    await card.click()
    await expect(card.getByRole('button', { name: 'Details' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(await title.innerText()).toBe('Guatemala Huehuetenango')
    await expect(card.getByText('Sey', { exact: true })).toBeVisible()
    const expanded = await card.evaluate((el, longText) => {
      const name = el.querySelector('.font-medium')
      const roasterLine = [...el.querySelectorAll('p')].find(
        (p) => p.textContent === 'Sey',
      )
      if (!name || !roasterLine) return null
      const lengthen = (root: Element, text: string) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.textContent?.includes(text)) {
            node.textContent += longText
            return true
          }
        }
        return false
      }
      if (
        !lengthen(name, 'Guatemala Huehuetenango') ||
        !lengthen(roasterLine, 'Sey')
      )
        return null
      const measure = (root: Element) => ({
        lines:
          root.getBoundingClientRect().height /
          parseFloat(getComputedStyle(root).lineHeight),
        clipped: [root, ...root.querySelectorAll('*')].filter(
          (node) =>
            node.getClientRects().length > 0 &&
            (getComputedStyle(node).webkitLineClamp !== 'none' ||
              node.scrollHeight - node.clientHeight > 1),
        ).length,
      })
      return { name: measure(name), roaster: measure(roasterLine) }
    }, ' Washed Natural Anaerobic Honey Lot 42'.repeat(4))
    expect(expanded).not.toBeNull()
    if (!expanded) return
    expect(expanded.name.lines).toBeGreaterThan(2.5)
    expect(expanded.roaster.lines).toBeGreaterThan(1.5)
    expect(expanded.name.clipped, 'expanded name clamped').toBe(0)
    expect(expanded.roaster.clipped, 'expanded roaster clamped').toBe(0)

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

for (const { textSize, framed } of [
  { textSize: '100%', framed: true },
  { textSize: '200%', framed: false },
]) {
  test(`coffees page on a 320px phone at ${textSize} text ${framed ? 'keeps' : 'drops'} the panel frame`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 844 })
    await page.goto('/coffees')
    const cards = page.locator(mobileCards)
    await expect(cards.first()).toBeVisible()
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = size
    }, textSize)
    const panel = page
      .locator('[data-slot="card"]')
      .filter({ has: cards.first() })
    await expect(panel).toHaveCount(1)
    const frame = await panel.evaluate((el) => {
      const style = getComputedStyle(el)
      return ['Top', 'Right', 'Bottom', 'Left'].map((side) => [
        parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`)),
        parseFloat(style.getPropertyValue(`padding-${side.toLowerCase()}`)),
      ])
    })
    expect(frame).toEqual(
      Array.from({ length: 4 }, () => (framed ? [1, 24] : [0, 0])),
    )
    const surface = await panel.evaluate((el) => {
      const style = getComputedStyle(el)
      return { background: style.backgroundColor, shadow: style.boxShadow }
    })
    if (framed) {
      expect(surface.background).toBe('rgb(255, 255, 255)')
      expect(surface.shadow).toMatch(/rgba\(0, 0, 0, 0\.\d+\)/)
    } else {
      expect(surface.background).toMatch(/transparent|rgba\(.*, 0\)$/)
      expect(surface.shadow).not.toMatch(/rgba\(0, 0, 0, 0\.\d+\)/)
    }
  })
}

for (const width of [320, 390]) {
  test(`coffees page at ${width}px and normal text keeps Add Coffee beside the heading`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/coffees')
    const heading = page.getByRole('heading', { name: 'Coffees', level: 1 })
    const button = page.getByRole('button', { name: /Add Coffee/ })
    await expect(button).toBeVisible()
    const headingBox = await heading.boundingBox()
    const buttonBox = await button.boundingBox()
    expect(headingBox).not.toBeNull()
    expect(buttonBox).not.toBeNull()
    if (!headingBox || !buttonBox) return
    expect(buttonBox.x).toBeGreaterThanOrEqual(
      headingBox.x + headingBox.width - 1,
    )
    expect(buttonBox.y).toBeLessThan(headingBox.y + headingBox.height)
    expect(headingBox.y).toBeLessThan(buttonBox.y + buttonBox.height)
  })
}

for (const { width, textSize } of [
  { width: 320, textSize: '200%' },
  { width: 350, textSize: '125%' },
]) {
  test(`a card name with one word wider than the card wraps inside it at ${width}px and ${textSize} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/brews?method=aeropress')
    const card = page.locator(mobileCards).first()
    await expect(card).toBeVisible()
    await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible()
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = size
    }, textSize)
    const layout = await card.evaluate((el) => {
      const title = el.querySelector('.font-medium')
      if (!title) return null
      title.textContent = 'Wolfeschlegelsteinhausenbergerdorff'
      const titleBox = title.getBoundingClientRect()
      const cardBox = el.getBoundingClientRect()
      return {
        page:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
        card: el.scrollWidth - el.clientWidth,
        title: Math.max(
          title.scrollWidth - title.clientWidth,
          getComputedStyle(title).webkitLineClamp === 'none'
            ? title.scrollHeight - title.clientHeight
            : 0,
        ),
        right: titleBox.right - cardBox.right,
        lines: titleBox.height / parseFloat(getComputedStyle(title).lineHeight),
      }
    })
    expect(layout).not.toBeNull()
    if (!layout) return
    expect(layout.page, 'page scrolls sideways').toBeLessThanOrEqual(0)
    expect(layout.card, 'card scrolls sideways').toBeLessThanOrEqual(0)
    expect(layout.title, 'title clipped').toBeLessThanOrEqual(1)
    expect(layout.right, 'title past the card edge').toBeLessThanOrEqual(0)
    expect(Math.round(layout.lines)).toBe(2)
  })
}

for (const { width, textSize } of [
  { width: 320, textSize: '200%' },
  { width: 350, textSize: '125%' },
]) {
  test(`the coffee filter keeps long coffee names inside it at ${width}px and ${textSize} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    const trigger = page.getByRole('button', { name: 'All coffees' })
    const option = page.getByRole('option', {
      name: 'Guatemala Huehuetenango',
    })
    const openFilter = async () => {
      await page.goto('/brews?method=espresso')
      await expect(trigger).toBeVisible()
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = size
      }, textSize)
      await clickUntil(trigger, option)
    }
    const measure = (el: Element, word: string | null) => {
      const label = el.querySelector('span')
      const text = label
        ? [...label.childNodes].find((node) => node.nodeType === 3)
        : undefined
      if (word && text) text.textContent = word
      const overflow = (box: Element | null) =>
        box
          ? Math.max(
              box.scrollWidth - box.clientWidth,
              box.scrollHeight - box.clientHeight,
            )
          : Infinity
      const brokenWords = []
      if (text) {
        for (const match of (text.textContent ?? '').matchAll(/\S+/g)) {
          const range = document.createRange()
          range.setStart(text, match.index)
          range.setEnd(text, match.index + match[0].length)
          if (range.getClientRects().length > 1) brokenWords.push(match[0])
        }
      }
      const labelBox = label?.getBoundingClientRect()
      return {
        text: el.textContent,
        clipped: Math.max(overflow(el), overflow(label)),
        right: (labelBox?.right ?? Infinity) - el.getBoundingClientRect().right,
        lines: label
          ? label.getBoundingClientRect().height /
            parseFloat(getComputedStyle(label).lineHeight)
          : 0,
        brokenWords,
        page:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      }
    }
    const longWord = 'Wolfeschlegelsteinhausenbergerdorff'

    await openFilter()
    expect(await clippedInside(option)).toEqual([])
    const optionName = await option.evaluate(measure, null)
    expect(optionName.brokenWords).toEqual([])
    expect(optionName.clipped, 'option name cut off').toBeLessThanOrEqual(1)
    expect(optionName.right).toBeLessThanOrEqual(0)
    expect(optionName.page, 'page scrolls sideways').toBeLessThanOrEqual(0)

    const longOption = await option.evaluate(measure, longWord)
    expect(longOption.text).toBe(longWord)
    expect(longOption.clipped, 'option label cut off').toBeLessThanOrEqual(1)
    expect(longOption.right).toBeLessThanOrEqual(0)
    expect(longOption.lines).toBeGreaterThan(1.5)
    expect(longOption.page, 'page scrolls sideways').toBeLessThanOrEqual(0)

    await openFilter()
    await option.click()
    const selected = page.getByRole('button', {
      name: 'Guatemala Huehuetenango · Sey',
      exact: true,
    })
    await expect(selected).toBeVisible()
    const name = await selected.evaluate(measure, null)
    expect(name.brokenWords).toEqual([])
    expect(name.clipped, 'name cut off').toBeLessThanOrEqual(1)
    expect(name.right).toBeLessThanOrEqual(0)
    expect(name.page, 'page scrolls sideways').toBeLessThanOrEqual(0)
    expect(await clippedInside(selected)).toEqual([])

    const longName = await selected.evaluate(measure, longWord)
    expect(longName.text).toBe(longWord)
    expect(longName.clipped, 'long name cut off').toBeLessThanOrEqual(1)
    expect(longName.right).toBeLessThanOrEqual(0)
    expect(longName.lines).toBeGreaterThan(1.5)
    expect(longName.page, 'page scrolls sideways').toBeLessThanOrEqual(0)
  })
}

test('at normal text on a 1440px screen, the coffee filter matches the search box and centers a wrapped name', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/brews?method=espresso')
  const trigger = page.getByRole('button', { name: 'All coffees' })
  const search = page.getByPlaceholder('Filter shots...')
  await expect(trigger).toBeVisible()
  await expect(search).toBeVisible()
  await expect(async () => {
    const triggerBox = await trigger.boundingBox()
    const searchBox = await search.boundingBox()
    expect(triggerBox).not.toBeNull()
    expect(searchBox).not.toBeNull()
    expect(
      Math.abs((triggerBox?.height ?? 0) - (searchBox?.height ?? Infinity)),
    ).toBeLessThanOrEqual(0.5)
  }).toPass({ timeout: 10_000 })

  const option = page.getByRole('option', { name: 'Guatemala Huehuetenango' })
  await clickUntil(trigger, option)
  await option.click()
  const selected = page.getByRole('button', {
    name: 'Guatemala Huehuetenango · Sey',
    exact: true,
  })
  await expect(selected).toBeVisible()
  const wrapped = await selected.evaluate((el) => {
    const label = el.querySelector('span')
    if (!label) return null
    label.textContent =
      'Guatemala Huehuetenango · Counter Culture Coffee · Finca El Injerto Pacamara Natural'
    return {
      lines:
        label.getBoundingClientRect().height /
        parseFloat(getComputedStyle(label).lineHeight),
      align: getComputedStyle(label).textAlign,
      clipped: el.scrollHeight - el.clientHeight,
    }
  })
  expect(wrapped).not.toBeNull()
  if (!wrapped) return
  expect(wrapped.lines).toBeGreaterThan(2.5)
  expect(wrapped.align).toBe('center')
  expect(wrapped.clipped, 'wrapped name cut off').toBeLessThanOrEqual(1)
  expect(
    await clippedInside(
      page.getByRole('button', { name: /^Guatemala Huehuetenango · / }),
    ),
  ).toEqual([])
})
