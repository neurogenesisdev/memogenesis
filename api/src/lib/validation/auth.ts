import { z } from 'zod';
import { ProductSourceSchema } from './cards';

/**
 * Signup request validation schema.
 */
export const SignupRequestSchema = z
  .object({
    email: z.string().email('Invalid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be at most 72 characters'), // bcrypt limit
    product_source: ProductSourceSchema.optional(),
  })
  .strict();

export type SignupRequest = z.infer<typeof SignupRequestSchema>;

/**
 * Login request validation schema.
 */
export const LoginRequestSchema = z
  .object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(1, 'Password is required'),
    product_source: ProductSourceSchema.optional(),
  })
  .strict();

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

/**
 * Token refresh request validation schema.
 */
export const RefreshRequestSchema = z
  .object({
    refresh_token: z.string().min(1, 'Refresh token is required'),
    product_source: ProductSourceSchema.optional(),
  })
  .strict();

export type RefreshRequest = z.infer<typeof RefreshRequestSchema>;

/**
 * Auth response schema (for documentation/testing).
 */
export const AuthResponseSchema = z.object({
  request_id: z.string().uuid(),
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number().int().positive(),
  user: z.object({
    id: z.string().uuid(),
    email: z.string().email(),
  }),
});

export type AuthResponse = z.infer<typeof AuthResponseSchema>;
