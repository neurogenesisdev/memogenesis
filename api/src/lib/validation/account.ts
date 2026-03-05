import { z } from 'zod';
import { Bcp47Schema, ProductSourceSchema } from './cards';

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

// ---------------------------------------------------------------------------
// PATCH /account/language — request body
// ---------------------------------------------------------------------------

export const UpdateLanguageSchema = z
  .object({
    product_source: ProductSourceSchema,
    user_language: Bcp47Schema.nullable(),
  })
  .strict();

export type UpdateLanguageRequest = z.infer<typeof UpdateLanguageSchema>;
