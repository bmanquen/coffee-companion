import { readFileSync } from 'node:fs'
import {
  FREE_GEAR,
  OFF_SHELF_COFFEE,
  OFF_SHELF_DIALED_IN_COFFEE,
  ON_SHELF_COFFEE,
} from '@coffee-companion/api/db/e2e-library'
import {
  clearFreeBrewingDevices,
  fillFreeBrewingDevices,
} from '@coffee-companion/api/db/seed-e2e'
import { SEALED_SHOT } from '@coffee-companion/brew-display'
import { expect, test } from '@playwright/test'
import {
  clickUntil,
  clippedByAncestors,
  clippedInside,
  expandRow,
  pickOption,
  rowFor,
} from './helpers'
import type { Page } from '@playwright/test'

// The Free reading experience, driven in a real browser. Runs in the
// `authed-free` project: the seeded identity holding the shared library with no
// Grant (see playwright.config.ts), so its Shelf holds five Coffees and the
// library's last two have fallen off it.
//
// The granted half of the same library is asserted in plan.data.spec.ts.
//
// These tests are order-independent on purpose — Playwright runs a file's tests
// in parallel, and the last one promotes a Coffee back onto the Shelf. Nothing
// here reads the Coffee that promotion displaces.

// Chooses a form SearchSelect's option, leaving an already-chosen one alone —
// picking the selected option again clears the field. Addressed by id rather
// than by its placeholder, the way the other form specs do, because a prefilled
// SearchSelect shows its value instead of the placeholder.
async function pick(page: Page, field: string, option: string) {
  const trigger = page.locator(`#${field}`)
  if (((await trigger.textContent()) ?? '').includes(option)) return
  await pickOption(trigger, page.getByRole('option', { name: option }))
}

test('a coffee off the Shelf reads as Sealed, and says how to reopen it', async ({
  page,
}) => {
  await page.goto('/brews')

  const sealed = rowFor(page, OFF_SHELF_DIALED_IN_COFFEE.name)
  await expect(sealed.getByText(/^Sealed/)).toBeVisible()
  await expect(sealed.getByRole('link', { name: 'Unlock' })).toHaveAttribute(
    'href',
    '/pricing',
  )
  // Still reported as a Brew that exists, without the settings that are the
  // thing being paid for.
  await expect(
    sealed.getByText(OFF_SHELF_DIALED_IN_COFFEE.grindSetting, { exact: true }),
  ).toHaveCount(0)
})

test('the dashboard Seals the same brew the brews list does', async ({
  page,
}) => {
  // Sealing is enforced on the server, but each feed applies it for itself, so
  // the screens are checked separately.
  await page.goto('/dashboard?method=espresso')
  await expect(page.locator('button[aria-label="Account menu"]')).toBeAttached()

  // The feed pages at five, which is exactly the Shelf — so the Sealed brews
  // are never on the first page. Filter to the coffee instead of paging to it.
  await page.getByRole('button', { name: 'All coffees' }).click()
  await page
    .getByRole('option', { name: OFF_SHELF_DIALED_IN_COFFEE.name })
    .click()

  const sealed = rowFor(page, OFF_SHELF_DIALED_IN_COFFEE.name)
  await expect(sealed.getByText(/^Sealed/).first()).toBeVisible()
  await expect(
    sealed.getByText(OFF_SHELF_DIALED_IN_COFFEE.grindSetting, { exact: true }),
  ).toHaveCount(0)
})

test('a coffee on the Shelf stays fully readable', async ({ page }) => {
  await page.goto('/brews')

  const readable = rowFor(page, ON_SHELF_COFFEE.name)
  await expect(
    readable.getByText(ON_SHELF_COFFEE.grindSetting, { exact: true }),
  ).toBeVisible()
  await expect(readable.getByText(/^Sealed/)).toHaveCount(0)
})

test('an off-Shelf coffee still reads as Dialed-in when its Brew is Sealed', async ({
  page,
}) => {
  await page.goto('/coffees')

  const table = await expandRow(page, OFF_SHELF_DIALED_IN_COFFEE.name)

  await expect(table.locator('.opacity-100').getByText('Yes')).toBeVisible()
})

test('the coffee library says the Shelf is full and why an off-Shelf coffee reads Sealed', async ({
  page,
}) => {
  await page.goto('/coffees')

  const shelf = page.getByRole('group', { name: 'Your Shelf' })
  await expect(shelf.getByText('5 of 5 on your Shelf')).toBeVisible()
  await expect(shelf.getByRole('link', { name: 'See Pro' })).toHaveAttribute(
    'href',
    '/pricing',
  )
  await expect(
    rowFor(page, OFF_SHELF_DIALED_IN_COFFEE.name).getByText('Off your Shelf'),
  ).toBeVisible()

  const table = await expandRow(page, OFF_SHELF_DIALED_IN_COFFEE.name)
  const open = table.locator('.opacity-100')
  await expect(open.getByText(/This Coffee is off your Shelf/)).toBeVisible()
  await expect(open.getByRole('link', { name: 'Log a brew' })).toHaveAttribute(
    'href',
    '/brews',
  )
})

test('a phone card keeps the whole Off your Shelf badge inside its clamped title at 200% text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 })
  await page.goto('/coffees')
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  const badge = page
    .locator('div.lg\\:hidden > div.rounded-lg.border')
    .filter({ hasText: OFF_SHELF_DIALED_IN_COFFEE.name })
    .getByText('Off your Shelf', { exact: true })
  await expect(badge).toBeVisible()

  const overflow = await badge.evaluate((el) => {
    const title = el.parentElement?.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    return {
      clipped: el.scrollWidth - el.clientWidth,
      right: box.right - (title?.right ?? 0),
      bottom: box.bottom - (title?.bottom ?? 0),
    }
  })
  expect(overflow.clipped).toBeLessThanOrEqual(0)
  expect(overflow.right).toBeLessThanOrEqual(0)
  expect(overflow.bottom).toBeLessThanOrEqual(0)
})

test('an off-Shelf coffee is still loggable, and the new brew reads straight away', async ({
  page,
}) => {
  // A marker unique to this run, so the shot logged here is addressable among
  // whatever else the suite has left behind.
  const grindSetting = `F${Date.now() % 100000}`

  await page.goto('/espresso/new')

  await pick(page, 'coffeeId', OFF_SHELF_COFFEE.name)
  // The form prefills the setup from the coffee's most recent readable shot, so
  // whether these are already filled depends on whether this coffee has been
  // brewed since it fell off the Shelf. Filled either way.
  await pick(page, 'grinderId', FREE_GEAR.grinder)
  await pick(page, 'brewingDeviceId', FREE_GEAR.brewingDevice)

  await page.getByLabel('Dose (g)').fill('18')
  await page.getByLabel('Yield (g)').fill('36')
  await page.getByLabel('Time (s)').fill('30')
  await page.getByLabel('Grind Setting').fill(grindSetting)

  await page.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(page).toHaveURL(/\/brews\?method=espresso\b/)

  // The fresh Brew is readable...
  const fresh = rowFor(page, grindSetting)
  await expect(fresh.getByText(grindSetting, { exact: true })).toBeVisible()
  await expect(fresh.getByText(/^Sealed/)).toHaveCount(0)

  // ...while what was Sealed on that coffee stays Sealed.
  await expect(
    rowFor(page, OFF_SHELF_COFFEE.name).filter({ hasText: 'Sealed' }).first(),
  ).toBeVisible()
})

test('a Free user can export Sealed Brews in full', async ({ page }) => {
  await page.goto('/account')

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export data' }).click()
  const download = await downloadPromise
  const path = await download.path()
  if (!path) throw new Error('export download wrote no file')

  const exported: {
    brews: {
      espresso: Array<{
        coffee: { name: string }
        grindSetting: string | null
        dose: string | null
      }>
    }
  } = JSON.parse(readFileSync(path, 'utf8'))
  const sealed = exported.brews.espresso.find(
    (brew) => brew.coffee.name === OFF_SHELF_DIALED_IN_COFFEE.name,
  )

  expect(download.suggestedFilename()).toBe('coffee-companion-export.json')
  expect(sealed?.grindSetting).toBe(OFF_SHELF_DIALED_IN_COFFEE.grindSetting)
  expect(sealed?.dose).toBe('18')
})

test('at normal text on a 390px phone, the grinder limit sits beside its heading', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/equipment')
  const heading = page.getByRole('heading', { name: 'Grinders' })
  const block = page.getByText(/^Free holds 1 Grinder/).locator('..')
  await expect(block).toBeVisible()

  const headingBox = await heading.boundingBox()
  const blockBox = await block.boundingBox()
  const headingRight = (headingBox?.x ?? 0) + (headingBox?.width ?? 0)
  expect((blockBox?.x ?? 0) - headingRight).toBeGreaterThanOrEqual(10)
  expect((blockBox?.x ?? 0) - headingRight).toBeLessThanOrEqual(14)
  expect(blockBox?.y ?? Infinity).toBeLessThan(
    (headingBox?.y ?? 0) + (headingBox?.height ?? 0),
  )
  expect(headingBox?.y ?? Infinity).toBeLessThan(
    (blockBox?.y ?? 0) + (blockBox?.height ?? 0),
  )

  const sentenceBox = await page
    .getByText(/^Free holds 1 Grinder/)
    .boundingBox()
  const buttonBox = await block
    .getByRole('button', { name: 'See plans' })
    .boundingBox()
  expect(sentenceBox).not.toBeNull()
  expect(buttonBox).not.toBeNull()
  if (!sentenceBox || !buttonBox) return
  expect(buttonBox.x).toBeGreaterThanOrEqual(
    sentenceBox.x + sentenceBox.width - 1,
  )
  expect(buttonBox.y).toBeLessThan(sentenceBox.y + sentenceBox.height)
  expect(sentenceBox.y).toBeLessThan(buttonBox.y + buttonBox.height)
})

const largeTextSizes = [
  { width: 320, textSize: '200%' },
  { width: 560, textSize: '200%' },
  { width: 520, textSize: '175%' },
  { width: 430, textSize: '150%' },
  { width: 350, textSize: '125%' },
]

async function expectLimitInsidePanel(
  page: Page,
  { width, textSize }: { width: number; textSize: string },
  gear: { heading: string; sentence: RegExp; tab: string | null },
) {
  await page.setViewportSize({ width, height: 844 })
  await page.goto('/equipment')
  const heading = page.getByRole('heading', { name: gear.heading })
  if (gear.tab) {
    await clickUntil(page.getByRole('tab', { name: gear.tab }), heading)
  }
  const panel = page.locator('[data-slot="card"]').filter({ has: heading })
  const seePlans = panel.getByRole('button', { name: 'See plans' })
  await expect(seePlans).toBeVisible()
  await page.evaluate((size) => {
    document.documentElement.style.fontSize = size
  }, textSize)

  const sentence = panel.getByText(gear.sentence)
  await expect(sentence).toBeVisible()
  const clippedSentence = await sentence.evaluate((el) =>
    Math.max(
      ...[el, el.parentElement].map((box) =>
        box
          ? Math.max(
              box.scrollWidth - box.clientWidth,
              box.scrollHeight - box.clientHeight,
            )
          : Infinity,
      ),
    ),
  )
  expect(clippedSentence, 'limit sentence cut off').toBeLessThanOrEqual(1)
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow, 'page scrolls sideways').toBeLessThanOrEqual(0)
  const contentRight = await panel.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return box.right - parseFloat(getComputedStyle(el).paddingRight)
  })
  const box = await seePlans.boundingBox()
  expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(
    contentRight + 1,
  )
  const clippedButton = await seePlans.evaluate((el) =>
    Math.max(
      el.scrollWidth - el.clientWidth,
      el.scrollHeight - el.clientHeight,
    ),
  )
  expect(clippedButton, 'See plans cut off').toBeLessThanOrEqual(1)
  expect(await clippedInside(panel)).toEqual([])
}

for (const size of largeTextSizes) {
  test(`at ${size.textSize} text on a ${size.width}px phone, the grinder limit stays inside its panel`, async ({
    page,
  }) => {
    await expectLimitInsidePanel(page, size, {
      heading: 'Grinders',
      sentence: /^Free holds 1 Grinder/,
      tab: null,
    })
  })
}

test.describe('brewing device limit', () => {
  test.skip(
    Boolean(process.env.E2E_BASE_URL),
    'adds devices to the local test database',
  )
  test.describe.configure({ mode: 'serial' })
  test.beforeAll(fillFreeBrewingDevices)
  test.afterAll(clearFreeBrewingDevices)

  test('at normal text on a 390px phone, the brewing device limit sits beside its heading', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/equipment')
    const heading = page.getByRole('heading', { name: 'Brewing Devices' })
    await clickUntil(
      page.getByRole('tab', { name: 'Brewing Devices' }),
      heading,
    )
    const block = page.getByText(/^Free holds 3 Brewing Devices/).locator('..')
    await expect(block).toBeVisible()

    const headingBox = await heading.boundingBox()
    const blockBox = await block.boundingBox()
    expect(headingBox).not.toBeNull()
    expect(blockBox).not.toBeNull()
    if (!headingBox || !blockBox) return
    const gap = blockBox.x - (headingBox.x + headingBox.width)
    expect(gap).toBeGreaterThanOrEqual(10)
    expect(gap).toBeLessThanOrEqual(14)
    expect(blockBox.y).toBeLessThan(headingBox.y + headingBox.height)
    expect(headingBox.y).toBeLessThan(blockBox.y + blockBox.height)

    const sentenceBox = await page
      .getByText(/^Free holds 3 Brewing Devices/)
      .boundingBox()
    const buttonBox = await block
      .getByRole('button', { name: 'See plans' })
      .boundingBox()
    expect(sentenceBox).not.toBeNull()
    expect(buttonBox).not.toBeNull()
    if (!sentenceBox || !buttonBox) return
    expect(buttonBox.x).toBeGreaterThanOrEqual(
      sentenceBox.x + sentenceBox.width - 1,
    )
    expect(buttonBox.y).toBeLessThan(sentenceBox.y + sentenceBox.height)
    expect(sentenceBox.y).toBeLessThan(buttonBox.y + buttonBox.height)
  })

  for (const size of largeTextSizes) {
    test(`at ${size.textSize} text on a ${size.width}px phone, the brewing device limit stays inside its panel`, async ({
      page,
    }) => {
      await expectLimitInsidePanel(page, size, {
        heading: 'Brewing Devices',
        sentence: /^Free holds 3 Brewing Devices/,
        tab: 'Brewing Devices',
      })
    })
  }
})

test('at normal text on a 390px phone, the method menu keeps last-brewed beside each method and the Shelf count beside its slots', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/dashboard')
  await clickUntil(
    page.getByRole('button', { name: /Brewing method/ }),
    page.getByRole('option', { name: /AeroPress/ }),
  )
  const options = await page.getByRole('option').evaluateAll((elements) =>
    elements.map((option) => {
      const label = option
        .querySelector('span > span:first-child')
        ?.getBoundingClientRect()
      const recency = option
        .querySelector('span > span:last-child')
        ?.getBoundingClientRect()
      return Boolean(
        label &&
        recency &&
        recency.left >= label.right &&
        recency.top < label.bottom &&
        label.top < recency.bottom,
      )
    }),
  )
  expect(options.length).toBeGreaterThan(0)
  for (const beside of options) expect(beside).toBe(true)

  await page.goto('/coffees')
  const shelf = page.getByRole('group', { name: 'Your Shelf' })
  await expect(shelf).toBeVisible()
  const slotsAndCount = await shelf.evaluate((group) => {
    const row = group.firstElementChild
    const slots = row?.firstElementChild?.getBoundingClientRect()
    const count = row?.lastElementChild?.getBoundingClientRect()
    return Boolean(
      slots &&
      count &&
      count.left >= slots.right &&
      count.top < slots.bottom &&
      slots.top < count.bottom,
    )
  })
  expect(slotsAndCount).toBe(true)
})

for (const { width, textSize } of [
  { width: 320, textSize: '112.5%' },
  { width: 360, textSize: '125%' },
  { width: 390, textSize: '137.5%' },
  { width: 430, textSize: '150%' },
  { width: 320, textSize: '200%' },
]) {
  test(`at ${textSize} text on a ${width}px phone, the method picker menu and its options fit`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/dashboard')
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = size
    }, textSize)
    await clickUntil(
      page.getByRole('button', { name: /Brewing method/ }),
      page.getByRole('option', { name: /AeroPress/ }),
    )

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
    expect(clippedOptions).toEqual([])
    const hiddenRecency = await page
      .getByRole('option')
      .evaluateAll((options) =>
        options
          .filter((option) => {
            const box = option.getBoundingClientRect()
            const recency = option.querySelector('span > span:last-child')
            const edge = recency?.getBoundingClientRect()
            const row = recency?.parentElement
            return !(
              edge &&
              row &&
              edge.width > 0 &&
              edge.left >= box.left &&
              edge.right <= box.right + 0.5 &&
              edge.top >= box.top - 0.5 &&
              edge.bottom <= box.bottom + 0.5 &&
              row.scrollHeight <= row.clientHeight + 1
            )
          })
          .map((option) => option.textContent),
      )
    expect(hiddenRecency, 'last-brewed text hidden or cut off').toEqual([])
    const options = page.getByRole('option')
    await expect(options).toHaveCount(5)
    for (const option of await options.all()) {
      const spans = await option.evaluate((el) =>
        [...el.querySelectorAll('span > span')].map((span) => {
          const box = span.getBoundingClientRect()
          return box.width > 1 && box.height > 1
        }),
      )
      expect(spans).toEqual([true, true])
      expect(await clippedInside(option)).toEqual([])
    }
    await expect(
      page.getByRole('option', { name: /AeroPress/ }).getByText('No brews yet'),
    ).toBeVisible()
  })
}

test('at normal text on a 390px phone, a Sealed row keeps Unlock beside its message', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/brews')
  const unlock = page
    .locator('div.lg\\:hidden')
    .getByRole('link', { name: 'Unlock' })
    .first()
  await expect(unlock).toBeVisible()
  const message = unlock.locator('xpath=../span')

  const messageBox = await message.boundingBox()
  const unlockBox = await unlock.boundingBox()
  expect(unlockBox?.x ?? 0).toBeGreaterThanOrEqual(
    (messageBox?.x ?? Infinity) + (messageBox?.width ?? 0),
  )
  expect(unlockBox?.y ?? Infinity).toBeLessThan(
    (messageBox?.y ?? 0) + (messageBox?.height ?? 0),
  )
  expect(messageBox?.y ?? Infinity).toBeLessThan(
    (unlockBox?.y ?? 0) + (unlockBox?.height ?? 0),
  )
})

for (const width of [640, 800]) {
  test(`at 200% text on a ${width}px screen, the off-Shelf banner gives its message room`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1024 })
    await page.goto('/coffees')
    await expect(page.getByRole('group', { name: 'Your Shelf' })).toBeVisible()
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    const offShelf = page
      .locator('div.lg\\:hidden > div.rounded-lg.border')
      .filter({ hasText: OFF_SHELF_DIALED_IN_COFFEE.name })
    const logBrew = offShelf.getByRole('link', { name: 'Log a brew' })
    await clickUntil(offShelf, logBrew)

    const message = offShelf.getByText(/^This Coffee is off your Shelf/)
    const ems = await message.evaluate(
      (el) =>
        el.getBoundingClientRect().width /
        parseFloat(getComputedStyle(el).fontSize),
    )
    expect(ems).toBeGreaterThanOrEqual(8)
    const messageBox = await message.boundingBox()
    const logBox = await logBrew.boundingBox()
    expect(logBox?.y ?? 0).toBeGreaterThanOrEqual(
      (messageBox?.y ?? Infinity) + (messageBox?.height ?? 0),
    )
    await expect(offShelf.getByRole('link', { name: 'See Pro' })).toBeVisible()
    const banner = logBrew.locator('xpath=../..')
    expect(await clippedInside(banner)).toEqual([])
    await expect(async () => {
      expect(await clippedByAncestors(banner)).toEqual([])
    }).toPass({ timeout: 5_000 })
  })
}

test('at normal text on a 390px phone, the off-Shelf banner keeps its buttons side by side', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/coffees')
  const offShelf = page
    .locator('div.lg\\:hidden > div.rounded-lg.border')
    .filter({ hasText: OFF_SHELF_DIALED_IN_COFFEE.name })
  const logBrew = offShelf.getByRole('link', { name: 'Log a brew' })
  const seePro = offShelf.getByRole('link', { name: 'See Pro' })
  await clickUntil(offShelf, logBrew)
  await expect(async () => {
    const logBox = await logBrew.boundingBox()
    const proBox = await seePro.boundingBox()
    expect(logBox).not.toBeNull()
    expect(proBox).not.toBeNull()
    if (!logBox || !proBox) return
    expect(proBox.x).toBeGreaterThanOrEqual(logBox.x + logBox.width)
    expect(proBox.y).toBeLessThan(logBox.y + logBox.height)
    expect(logBox.y).toBeLessThan(proBox.y + proBox.height)
  }).toPass({ timeout: 5_000 })
})

for (const { width, textSize } of [
  { width: 768, textSize: '100%' },
  { width: 1440, textSize: '200%' },
]) {
  test(`at ${textSize} text on a ${width}px screen, the off-Shelf banner keeps its message and buttons in a row`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1024 })
    await page.goto('/coffees')
    await expect(page.getByRole('group', { name: 'Your Shelf' })).toBeVisible()
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = size
    }, textSize)
    const offShelf = page
      .locator('div.lg\\:hidden > div.rounded-lg.border')
      .filter({ hasText: OFF_SHELF_DIALED_IN_COFFEE.name })
    const logBrew =
      width >= 1024
        ? (await expandRow(page, OFF_SHELF_DIALED_IN_COFFEE.name))
            .locator('.opacity-100')
            .getByRole('link', { name: 'Log a brew' })
        : offShelf.getByRole('link', { name: 'Log a brew' })
    if (width < 1024) await clickUntil(offShelf, logBrew)
    await expect(logBrew).toHaveCount(1)
    const layout = await logBrew.evaluate((link) => {
      const banner = link.parentElement?.parentElement
      const box = (el: Element | null | undefined) => {
        const rect = el?.getBoundingClientRect()
        return {
          left: rect?.left ?? 0,
          right: rect?.right ?? Infinity,
          top: rect?.top ?? Infinity,
          bottom: rect?.bottom ?? 0,
        }
      }
      const pro = [...(banner?.querySelectorAll('a') ?? [])].find(
        (a) => a.textContent === 'See Pro',
      )
      return {
        message: box(banner?.querySelector('p')),
        log: box(link),
        pro: box(pro),
      }
    })
    expect(layout.log.left).toBeGreaterThanOrEqual(layout.message.right)
    expect(layout.pro.left).toBeGreaterThanOrEqual(layout.log.right)
    for (const button of [layout.log, layout.pro]) {
      expect(button.top).toBeLessThan(layout.message.bottom)
      expect(layout.message.top).toBeLessThan(button.bottom)
    }
    expect(layout.pro.top).toBeLessThan(layout.log.bottom)
    expect(layout.log.top).toBeLessThan(layout.pro.bottom)
    const banner = logBrew.locator('xpath=../..')
    expect(await clippedInside(banner)).toEqual([])
    await expect(async () => {
      expect(await clippedByAncestors(banner)).toEqual([])
    }).toPass({ timeout: 5_000 })
  })
}

for (const path of ['/brews', '/coffees']) {
  for (const width of [320, 340]) {
    test(`at 200% text on a ${width}px phone, ${path} with Sealed and off-Shelf rows stays on screen`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(path)
      const cards = page.locator('div.lg\\:hidden > div.rounded-lg.border')
      const shelf = page.getByRole('group', { name: 'Your Shelf' })
      const offShelf = cards.filter({
        hasText: OFF_SHELF_DIALED_IN_COFFEE.name,
      })
      const required =
        path === '/coffees'
          ? [
              shelf.getByText(/on your Shelf$/),
              shelf.getByRole('link', { name: 'See Pro' }),
              offShelf.getByText(/^This Coffee is off your Shelf/),
              offShelf.getByRole('link', { name: 'Log a brew' }),
              offShelf.getByRole('link', { name: 'See Pro' }),
            ]
          : [
              cards.getByText(SEALED_SHOT).first(),
              cards.getByRole('link', { name: 'Unlock' }).first(),
            ]
      if (path === '/coffees') {
        await expect(shelf).toBeVisible()
        await clickUntil(
          offShelf,
          offShelf.getByRole('link', { name: 'Log a brew' }),
        )
      }
      for (const control of required) await expect(control).toBeVisible()
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%'
      })
      await expect(async () => {
        for (const control of required) {
          await expect(control).toBeVisible()
          const clipped = await control.evaluate((el) =>
            Math.max(
              ...[el, el.parentElement].map((box) =>
                box
                  ? Math.max(
                      box.scrollWidth - box.clientWidth,
                      box.scrollHeight - box.clientHeight,
                    )
                  : Infinity,
              ),
            ),
          )
          expect(clipped, 'message or action cut off').toBeLessThanOrEqual(1)
        }
      }).toPass({ timeout: 5_000 })

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      )
      expect(overflow, 'page scrolls sideways').toBeLessThanOrEqual(0)
      const clipped = await page.locator('main').evaluate((main) => {
        const viewport = document.documentElement.clientWidth
        return [...main.querySelectorAll('button, a')]
          .filter((el) => {
            const box = el.getBoundingClientRect()
            return (
              box.width > 0 &&
              (el.scrollWidth > el.clientWidth + 1 ||
                el.scrollHeight > el.clientHeight + 1 ||
                box.left < -1 ||
                box.right > viewport + 1)
            )
          })
          .map((el) => el.textContent)
      })
      expect(clipped).toEqual([])
      const notices =
        path === '/coffees'
          ? [
              shelf,
              offShelf
                .getByRole('link', { name: 'Log a brew' })
                .locator('xpath=../..'),
            ]
          : [cards.getByRole('link', { name: 'Unlock' }).first().locator('..')]
      await expect(async () => {
        for (const notice of notices) {
          expect(await clippedInside(notice)).toEqual([])
          const hiddenBy = await clippedByAncestors(notice)
          expect(hiddenBy, 'notice clipped by its card').toEqual([])
        }
      }).toPass({ timeout: 5_000 })
      if (path === '/brews') {
        const sealedTitle = cards
          .filter({ hasText: SEALED_SHOT })
          .first()
          .locator('.font-medium')
          .first()
        expect(
          await sealedTitle.evaluate(
            (el) => getComputedStyle(el).webkitLineClamp,
          ),
        ).toBe('none')
      }
      if (path === '/coffees') {
        const slots = await shelf
          .locator('[aria-hidden] > span')
          .evaluateAll((elements) =>
            elements.map((el) => {
              const box = el.getBoundingClientRect()
              return box.width > 1 && box.height > 1 && el.checkVisibility()
            }),
          )
        expect(slots).toEqual([true, true, true, true, true])
        for (const name of ['Log a brew', 'See Pro']) {
          const button = await offShelf
            .getByRole('link', { name })
            .evaluate((link) => {
              const style = getComputedStyle(link)
              return {
                padding:
                  Math.min(
                    parseFloat(style.paddingTop),
                    parseFloat(style.paddingBottom),
                  ) /
                  parseFloat(
                    getComputedStyle(document.documentElement).fontSize,
                  ),
                rems:
                  link.getBoundingClientRect().height /
                  parseFloat(
                    getComputedStyle(document.documentElement).fontSize,
                  ),
                align: style.textAlign,
              }
            })
          expect(
            button.padding,
            `${name} label touches its edge`,
          ).toBeGreaterThanOrEqual(0.375)
          expect(button.rems).toBeGreaterThanOrEqual(2)
          expect(button.align).toBe('center')
        }
      }
    })
  }
}
