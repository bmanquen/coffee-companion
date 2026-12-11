import { z } from 'zod'

export const storeEventSchema = z
  .object({
    app_user_id: z.string().min(1).optional(),
    transferred_from: z.array(z.string()).optional(),
    transferred_to: z.array(z.string()).optional(),
  })
  .refine(
    (event) =>
      Boolean(event.app_user_id) ||
      Boolean(event.transferred_from?.length) ||
      Boolean(event.transferred_to?.length),
  )

export type StoreEvent = z.infer<typeof storeEventSchema>

export const storeWebhookSchema = z.object({ event: storeEventSchema })
