import { z } from 'zod';

// ---------------------------------------------------------------------------
// Checkout Request schema
// ---------------------------------------------------------------------------

export const CheckoutRequestSchema = z
  .object({
    tier: z.enum(['pro', 'power']),
    success_url: z.string().url(),
    cancel_url: z.string().url(),
  })
  .strict();

export type CheckoutRequest = z.infer<typeof CheckoutRequestSchema>;
