import { createFileRoute } from '@tanstack/react-router'
import { revenueCatWebhookResponse } from '@/lib/revenuecat-webhook'

function handler({ request }: { request: Request }) {
  return revenueCatWebhookResponse(request)
}

export const Route = createFileRoute('/api/revenuecat-webhook')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
})
