import { z } from 'zod';
import { ProductSourceSchema } from './cards';

// ---------------------------------------------------------------------------
// Checkout Request schema
// ---------------------------------------------------------------------------

export const CheckoutRequestSchema = z
  .object({
    tier: z.enum(['plus', 'pro']),
    success_url: z.string().url(),
    cancel_url: z.string().url(),
    product_source: ProductSourceSchema,
  })
  .strict();

export type CheckoutRequest = z.infer<typeof CheckoutRequestSchema>;
