import { expect, test } from '@playwright/test'

test('the desktop sidebar shows the authenticated links without opening anything', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/dashboard')

  const sidebar = page.getByRole('navigation', { name: 'Main' })
  for (const name of ['Home', 'Coffee', 'Brews', 'Equipment', 'Account']) {
    await expect(
      sidebar.getByRole('link', { name, exact: true }),
    ).toBeVisible()
  }
  await expect(page.getByRole('button', { name: 'Sign Out' })).toBeVisible()
})
