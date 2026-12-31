import { isRedirect } from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'
import { seedBrewSetup } from '@/test/brew-setup'
import { makeGrinder } from '@/test/factories'
import { createTestProviders } from '@/test/providers'
import { trpcSuccess } from '@/test/trpc-response'
import { redirectToMissingSetup } from './brew-setup'

async function redirectFor(
  method: Parameters<typeof redirectToMissingSetup>[2],
  setup: Parameters<typeof seedBrewSetup>[2],
) {
  const { queryClient, trpc } = createTestProviders()
  seedBrewSetup(queryClient, trpc, setup)
  try {
    await redirectToMissingSetup(queryClient, trpc, method)
  } catch (thrown) {
    if (isRedirect(thrown)) return thrown.options
    throw thrown
  }
  return null
}

describe('redirectToMissingSetup', () => {
  it('lets the log form open once the method has a coffee, grinder and device', async () => {
    expect(await redirectFor('pourover', { deviceTypes: ['Pour Over'] })).toBe(
      null,
    )
  })

  it('sends the log form to the first missing step', async () => {
    expect(
      await redirectFor('espresso', { grinders: [], deviceTypes: [] }),
    ).toMatchObject({
      to: '/equipment/grinders/new',
      search: { from: 'setup' },
    })
  })

  it("counts only devices of the method's type", async () => {
    expect(
      await redirectFor('pourover', { deviceTypes: ['Espresso'] }),
    ).toMatchObject({
      to: '/equipment/brewing-devices/new',
      search: { from: 'setup', type: 'Pour Over' },
    })
  })

  it('reads a list again after a save invalidated it, instead of redirecting on the old one', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(trpcSuccess([makeGrinder()]))
    try {
      const { queryClient, trpc } = createTestProviders()
      seedBrewSetup(queryClient, trpc, { grinders: [] })
      await queryClient.invalidateQueries(trpc.grinder.list.queryFilter())

      await expect(
        redirectToMissingSetup(queryClient, trpc, 'espresso'),
      ).resolves.toBeUndefined()
      expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('grinder.list')
    } finally {
      fetchSpy.mockRestore()
    }
  })
})
