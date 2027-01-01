import { expect, test } from '@playwright/test'
import { clickUntil, pickBrewsMethod } from './helpers'

// Empty-state page tests. Run in the `authed-empty` project (bypass cookie for
// an unseeded user), so every authenticated page renders its empty state.

test('brews page shows the espresso setup checklist', async ({ page }) => {
  await page.goto('/brews')
  const checklist = page.getByRole('region', {
    name: 'Get ready for your first brew',
  })
  await expect(
    checklist.getByRole('link', { name: 'Add an espresso machine' }),
  ).toBeVisible()
  await expect(page.getByText(/No espresso shots yet/i)).toHaveCount(0)
})

test('brews page names the aeropress device in its checklist', async ({
  page,
}) => {
  await page.goto('/brews')
  const device = page.getByRole('link', { name: 'Add an AeroPress' })
  await pickBrewsMethod(page, 'AeroPress')
  await expect(device).toBeVisible()
})

test('Log Shot on an empty account opens Add Coffee, then returns', async ({
  page,
}) => {
  await page.goto('/dashboard')
  await page.getByRole('link', { name: 'Log Shot' }).click()
  await expect(page).toHaveURL(/\/coffees\/new\?from=setup/)
  await expect(page.getByRole('heading', { name: 'Add Coffee' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/dashboard/)
})

test('coffees page shows the empty state', async ({ page }) => {
  await page.goto('/coffees')
  await expect(page.getByText('No Coffees Yet')).toBeVisible()
})

test('equipment page shows empty grinder and device sections', async ({
  page,
}) => {
  await page.goto('/equipment')
  await expect(page.getByRole('heading', { name: 'Equipment' })).toBeVisible()
  // Grinders tab (default) empty state.
  await expect(page.getByText(/No grinders yet/i)).toBeVisible()
  // Brewing Devices empty state lives behind its own tab.
  const deviceEmptyState = page.getByText(/No brewing devices yet/i)
  await clickUntil(
    page.getByRole('tab', { name: 'Brewing Devices' }),
    deviceEmptyState,
  )
  await expect(deviceEmptyState).toBeVisible()
})
