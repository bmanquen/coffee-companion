// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { revenueCatWebhookResponse } from './revenuecat-webhook'

const URL = 'https://app.test/api/revenuecat-webhook'
const AUTH = 'Bearer rc-webhook-fixture'

const post = (body: unknown, authorization: string | null = AUTH) =>
  new Request(URL, {
    method: 'POST',
    headers: authorization ? { authorization } : {},
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

const purchase = {
  event: { type: 'INITIAL_PURCHASE', app_user_id: 'user-1' },
}

describe('revenueCatWebhookResponse', () => {
  it('is missing when no webhook authorization is configured', async () => {
    const sync = vi.fn()
    const response = await revenueCatWebhookResponse(
      post(purchase),
      undefined,
      sync,
    )

    expect(response.status).toBe(404)
    expect(sync).not.toHaveBeenCalled()
  })

  it('refuses a missing or wrong authorization header', async () => {
    const sync = vi.fn()
    const missing = await revenueCatWebhookResponse(
      post(purchase, null),
      AUTH,
      sync,
    )
    const wrong = await revenueCatWebhookResponse(
      post(purchase, 'Bearer nope'),
      AUTH,
      sync,
    )

    expect(missing.status).toBe(401)
    expect(wrong.status).toBe(401)
    expect(sync).not.toHaveBeenCalled()
  })

  it('refuses a method other than POST', async () => {
    const response = await revenueCatWebhookResponse(
      new Request(URL, { headers: { authorization: AUTH } }),
      AUTH,
      vi.fn(),
    )

    expect(response.status).toBe(405)
  })

  it('rejects a body that is not a RevenueCat event', async () => {
    const sync = vi.fn()
    const garbled = await revenueCatWebhookResponse(post('{'), AUTH, sync)
    const shapeless = await revenueCatWebhookResponse(
      post({ event: { type: 'INITIAL_PURCHASE' } }),
      AUTH,
      sync,
    )

    expect(garbled.status).toBe(400)
    expect(shapeless.status).toBe(400)
    expect(sync).not.toHaveBeenCalled()
  })

  it('syncs the named subscriber, including both sides of a transfer', async () => {
    const sync = vi.fn(() => Promise.resolve())
    const transfer = {
      event: {
        type: 'TRANSFER',
        app_user_id: 'user-2',
        transferred_from: ['user-1'],
        transferred_to: ['user-2'],
      },
    }

    const response = await revenueCatWebhookResponse(post(transfer), AUTH, sync)

    expect(response.status).toBe(200)
    expect(sync).toHaveBeenCalledWith({
      app_user_id: 'user-2',
      transferred_from: ['user-1'],
      transferred_to: ['user-2'],
    })
  })

  it('fails so RevenueCat retries when the sync throws', async () => {
    const response = await revenueCatWebhookResponse(post(purchase), AUTH, () =>
      Promise.reject(new Error('RevenueCat answered 503')),
    )

    expect(response.status).toBe(500)
  })
})
