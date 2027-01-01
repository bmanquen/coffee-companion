import { expect, test } from '@playwright/test'
import { E2E_USER_EMPTY } from '@coffee-companion/api/lib/e2e-auth'
import { clickUntil, pickOption } from './helpers'
import type { Page } from '@playwright/test'

// Runs in the `authed-data` project, which carries the e2e_auth bypass cookie
// (see playwright.config.ts). The dashboard has its own URL; the public root
// redirects an authenticated visitor here rather than showing them the pitch.

// The method switcher is a picker: a trigger button whose label is the current
// method, opening a listbox of every method. Open it, then click a row.
function methodTrigger(page: Page, method: string) {
  return page.getByRole('button', {
    name: `Brewing method ${method}`,
    exact: true,
  })
}
async function pickMethod(page: Page, current: string, next: RegExp) {
  await pickOption(
    methodTrigger(page, current),
    page.getByRole('option', { name: next }),
  )
}

// The same open on its own, for the tests that drive the listbox themselves.
const openPicker = (page: Page, method: string) =>
  clickUntil(methodTrigger(page, method), page.getByRole('option').first())

test('the dashboard renders at its own URL', async ({ page }) => {
  await page.goto('/dashboard')

  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Sign in', exact: true }),
  ).toHaveCount(0)
})

test('the public root redirects an authenticated visitor to the dashboard', async ({
  page,
}) => {
  await page.goto('/')

  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
})

test('signed-in pages carry the navigation chrome, with Home on the dashboard', async ({
  page,
}) => {
  await page.goto('/dashboard')
  await expect(page.locator('button[aria-label="Account menu"]')).toBeAttached()

  // The chrome hangs off the authenticated layout, so it renders on every
  // signed-in page.
  await expect(
    page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Home', exact: true }),
  ).toHaveAttribute('href', '/dashboard')
})

test('the signed-in chrome is there before the browser loads the session', async ({
  page,
}) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/auth/get-session**', async (route) => {
    await held
    await route.continue()
  })
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Account menu' }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Sign in', exact: true }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('navigation', { name: 'Primary' }),
    ).toBeVisible()

    await page.setViewportSize({ width: 1280, height: 900 })
    await expect(
      page.getByRole('complementary').getByRole('button', { name: 'Sign Out' }),
    ).toBeVisible()
  } finally {
    release()
  }
})

test('the server sends the signed-in chrome in the page itself', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    storageState: test.info().project.use.storageState,
    javaScriptEnabled: false,
  })
  try {
    const page = await context.newPage()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${baseURL}/dashboard`)
    await expect(
      page.getByRole('button', { name: 'Account menu' }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Sign in', exact: true }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('navigation', { name: 'Primary' }),
    ).toBeVisible()
    await page.setViewportSize({ width: 1280, height: 900 })
    await expect(
      page.getByRole('complementary').getByRole('button', { name: 'Sign Out' }),
    ).toBeVisible()
  } finally {
    await context.close()
  }
})

test('a page leaves the signed-in layout when the browser finds the session gone', async ({
  page,
}) => {
  await page.goto('/dashboard')
  await expect(page.locator('button[aria-label="Account menu"]')).toBeAttached()
  await page.waitForLoadState('networkidle')
  await page.route('**/api/auth/get-session**', (route) =>
    route.fulfill({ contentType: 'application/json', body: 'null' }),
  )
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('button[aria-label="Account menu"]')).toHaveCount(0)
})

test('the chrome shows changes the browser finds in the same account', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/dashboard')
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.route('**/api/auth/get-session**', async (route) => {
    const response = await route.fetch()
    const body: unknown = await response.json()
    if (
      typeof body !== 'object' ||
      body === null ||
      !('user' in body) ||
      typeof body.user !== 'object' ||
      body.user === null
    )
      return route.fulfill({ response })
    await route.fulfill({
      response,
      json: { ...body, user: { ...body.user, name: 'Renamed Tester' } },
    })
  })
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await clickUntil(
    page.getByRole('button', { name: 'Account menu' }),
    page.getByText('Renamed Tester').filter({ visible: true }),
  )
  await expect(page).toHaveURL(/\/dashboard$/)
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(
    page
      .getByRole('complementary')
      .getByRole('link', { name: /Renamed Tester/ }),
  ).toBeVisible()
})

test('a failed session check keeps a signed-in page open', async ({ page }) => {
  await page.route('**/api/auth/get-session**', (route) => route.abort())
  const failed = page.waitForEvent('requestfailed', (request) =>
    request.url().includes('/api/auth/get-session'),
  )
  await page.goto('/dashboard')
  await failed
  await page.waitForLoadState('networkidle')
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.locator('button[aria-label="Account menu"]')).toBeAttached()
})

async function expectEmptyAccount(page: Page) {
  await clickUntil(
    page.getByRole('button', { name: 'Account menu' }),
    page.getByText(`${E2E_USER_EMPTY}@example.com`),
  )
  await expect(page).toHaveURL(/\/dashboard/)
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await expect(page.getByText('Ethiopia Guji')).toHaveCount(0)
  expect(
    await page.evaluate(() => sessionStorage.getItem('rows-at-reload')),
  ).toBe('false')
}

async function openSeededDashboard(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/dashboard?method=aeropress')
  await expect(
    page.getByText('Ethiopia Guji').filter({ visible: true }).first(),
  ).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => {
    window.addEventListener('beforeunload', () => {
      sessionStorage.setItem(
        'rows-at-reload',
        String(document.body.innerText.includes('Ethiopia Guji')),
      )
    })
  })
}

test('switching accounts in another tab reloads the page for the new account', async ({
  page,
  context,
  baseURL,
}) => {
  await openSeededDashboard(page)
  await context.addCookies([
    { name: 'e2e_auth', value: E2E_USER_EMPTY, url: baseURL },
  ])
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expectEmptyAccount(page)
})

test('signing out and into another account in another tab reloads the page', async ({
  page,
  context,
  baseURL,
}) => {
  await openSeededDashboard(page)
  let checks = 0
  await page.route('**/api/auth/get-session**', (route) => {
    checks += 1
    return checks === 1
      ? route.fulfill({ contentType: 'application/json', body: 'null' })
      : route.continue()
  })
  await context.addCookies([
    { name: 'e2e_auth', value: E2E_USER_EMPTY, url: baseURL },
  ])
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expectEmptyAccount(page)
})

test('the picker lists every method alphabetically and switches feeds', async ({
  page,
}) => {
  await page.goto('/dashboard?method=espresso')
  await expect(page.locator('button[aria-label="Account menu"]')).toBeAttached()

  // Opening the picker lists all five methods alphabetically.
  await openPicker(page, 'Espresso')
  await expect(page.getByRole('option')).toHaveText([
    /^AeroPress/,
    /^Cold Brew/,
    /^Espresso/,
    /^French Press/,
    /^Pour Over/,
  ])

  // Choosing AeroPress swaps in its feed — the seeded brew's Method Variant
  // shows and the Log button points at /aeropress/new.
  await page.getByRole('option', { name: /AeroPress/ }).click()
  await expect(page.getByText('Standard').first()).toBeVisible()
  await expect(page.getByRole('link', { name: /Log Brew/i })).toHaveAttribute(
    'href',
    '/aeropress/new',
  )

  // Choosing Espresso swaps the feed and its log button back.
  await pickMethod(page, 'AeroPress', /Espresso/)
  await expect(page.getByRole('link', { name: /Log Shot/i })).toHaveAttribute(
    'href',
    '/espresso/new',
  )
})

test('the picker is keyboard-navigable', async ({ page }) => {
  await page.goto('/dashboard?method=espresso')

  // Open the picker and drive it entirely from the keyboard: focus lands in the
  // Command, arrow to the next row, Enter to choose it.
  await openPicker(page, 'Espresso')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')

  // The selection changed via keyboard alone (the trigger no longer reads
  // Espresso) and the URL now carries a method.
  await expect(methodTrigger(page, 'Espresso')).toHaveCount(0)
  await expect(page).toHaveURL(/[?&]method=/)
})

test('deep-linking a method via the URL opens that method', async ({
  page,
}) => {
  // Cold Brew has no seeded data, so the URL param — not recency — is what
  // selects it. The picker trigger reflects the selected method.
  await page.goto('/dashboard?method=coldbrew')

  await expect(methodTrigger(page, 'Cold Brew')).toBeVisible()
  await expect(page.getByRole('link', { name: /Log Brew/i })).toHaveAttribute(
    'href',
    '/cold-brew/new',
  )
})

test('choosing a method writes it to the URL', async ({ page }) => {
  await page.goto('/dashboard?method=espresso')

  await pickMethod(page, 'Espresso', /Cold Brew/)
  await expect(page).toHaveURL(/[?&]method=coldbrew\b/)
})

test('a reload preserves the selected method', async ({ page }) => {
  await page.goto('/dashboard?method=pourover')
  await expect(methodTrigger(page, 'Pour Over')).toBeVisible()

  await page.reload()
  await expect(methodTrigger(page, 'Pour Over')).toBeVisible()
})

test('the back button returns to the previous method', async ({ page }) => {
  await page.goto('/dashboard?method=espresso')
  await expect(methodTrigger(page, 'Espresso')).toBeVisible()

  await pickMethod(page, 'Espresso', /Cold Brew/)
  await expect(methodTrigger(page, 'Cold Brew')).toBeVisible()

  await page.goBack()
  await expect(methodTrigger(page, 'Espresso')).toBeVisible()
})
