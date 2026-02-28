import { z } from 'zod';
import { ProductSourceSchema } from './cards';

// ---------------------------------------------------------------------------
// DELETE /account — request body
// ---------------------------------------------------------------------------

export const DeleteAccountSchema = z
  .object({
    product_source: ProductSourceSchema,
    confirm: z.literal(true, { message: 'confirm must be true to delete account' }),
  })
  .strict();

export type DeleteAccountRequest = z.infer<typeof DeleteAccountSchema>;
