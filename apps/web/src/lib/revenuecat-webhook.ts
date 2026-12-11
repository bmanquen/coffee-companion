import { reportError } from '@coffee-companion/api/lib/report-error'
import { storeWebhookSchema } from '@coffee-companion/api/lib/store-event'
import { secretsEqual } from './purge-deleted-accounts'
import type { StoreEvent } from '@coffee-companion/api/lib/store-event'

type Sync = (event: StoreEvent) => Promise<void>

async function parsedEvent(request: Request): Promise<StoreEvent | null> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return null
  }
  const parsed = storeWebhookSchema.safeParse(body)
  return parsed.success ? parsed.data.event : null
}

export async function revenueCatWebhookResponse(
  request: Request,
  authorization = process.env.REVENUECAT_WEBHOOK_AUTH,
  sync?: Sync,
): Promise<Response> {
  const expected = authorization?.trim()
  if (!expected) return new Response(null, { status: 404 })

  if (request.method !== 'POST') return new Response(null, { status: 405 })

  const provided = request.headers.get('authorization')?.trim()
  if (!provided || !secretsEqual(provided, expected)) {
    return new Response(null, { status: 401 })
  }

  const event = await parsedEvent(request)
  if (!event) return new Response(null, { status: 400 })

  const run =
    sync ??
    (await import('@coffee-companion/api/lib/store-billing'))
      .syncStoreSubscriber
  try {
    await run(event)
  } catch (error) {
    reportError(error, {
      tags: { area: 'billing', operation: 'revenueCatWebhook' },
    })
    return new Response(null, { status: 500 })
  }
  return new Response(null, { status: 200 })
}
