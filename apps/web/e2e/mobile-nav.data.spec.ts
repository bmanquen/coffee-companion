import { expect, test } from '@playwright/test'

// The bottom tab bar and mobile header are shown/hidden purely via Tailwind
// media-query classes (`md:hidden` / `hidden md:inline-flex`). jsdom doesn't
// evaluate media queries, so the responsive behaviour is verified here in a
// real browser by toggling the viewport. Runs as the authenticated user.
const MOBILE = { width: 390, height: 844 }
// Portrait tablet, in the 768–1024 band. The nav chrome switches at lg (1024),
// so tablets get the mobile bottom bar — matching the card layout decision.
const TABLET = { width: 834, height: 1112 }
const DESKTOP = { width: 1280, height: 800 }

test('small screens show the bottom tab bar and header, not the sidebar', async ({
  page,
}) => {
  await page.setViewportSize(MOBILE)
  await page.goto('/dashboard')

  const bottomNav = page.getByRole('navigation', { name: 'Primary' })
  await expect(bottomNav).toBeVisible()
  await expect(bottomNav.getByRole('link', { name: 'Brews' })).toBeVisible()
  await expect(page.getByRole('banner')).toBeVisible()

  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('the bottom tab bar hides while a text field has focus', async ({
    page,
  }) => {
    await page.setViewportSize(MOBILE)
    await page.goto('/espresso/new')

    const bottomNav = page.getByRole('navigation', { name: 'Primary' })
    await expect(bottomNav).toBeVisible()

    await page.getByLabel('Time (s)').focus()
    await expect(bottomNav).toBeHidden()

    await page.getByLabel('Notes').focus()
    await expect(bottomNav).toBeHidden()

    await page.getByRole('button', { name: 'Log', exact: true }).focus()
    await expect(bottomNav).toBeVisible()
  })
})

test('with a mouse, the bottom tab bar stays while a text field has focus', async ({
  page,
}) => {
  await page.setViewportSize(TABLET)
  await page.goto('/espresso/new')

  await page.getByLabel('Time (s)').focus()
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()
})

test('tablet-width screens still use the mobile bottom tab bar (< lg)', async ({
  page,
}) => {
  await page.setViewportSize(TABLET)
  await page.goto('/dashboard')

  const bottomNav = page.getByRole('navigation', { name: 'Primary' })
  await expect(bottomNav).toBeVisible()
  await expect(bottomNav.getByRole('link', { name: 'Brews' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
})

test('large screens show the sidebar, not the mobile chrome', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP)
  await page.goto('/dashboard')

  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeHidden()
  await expect(page.getByRole('banner')).toBeHidden()
})
