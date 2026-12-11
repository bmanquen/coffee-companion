import { z } from 'zod'

export const storeEventSchema = z.object({
  app_user_id: z.string().min(1),
  transferred_from: z.array(z.string()).optional(),
  transferred_to: z.array(z.string()).optional(),
})

export type StoreEvent = z.infer<typeof storeEventSchema>

export const storeWebhookSchema = z.object({ event: storeEventSchema })
