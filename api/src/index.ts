import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { requestId } from './middleware/requestId';
import { contentSize } from './middleware/contentSize';
import { errorHandler } from './middleware/errorHandler';
import { auth } from './middleware/auth';
import { healthRoutes } from './routes/health';
import { authRoutes } from './routes/auth';
import { cardsRoutes } from './routes/cards';
import { assetsRoutes } from './routes/assets';
import { billingRoutes } from './routes/billing';
import { usageRoutes } from './routes/usage';
import type { Env, Variables } from './types';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Global middleware
app.use('*', logger());
app.use('*', cors());
app.use('*', requestId());

// Content size validation for POST/PUT/PATCH
app.use('*', contentSize());

// Global error handler
app.onError(errorHandler());

// Public routes
app.route('/health', healthRoutes);
app.route('/auth', authRoutes);

// Auth middleware for protected routes
app.use('/cards/*', auth());
app.use('/assets/*', auth());
app.use('/export/*', auth());
app.use('/usage/*', auth());
app.use('/billing/checkout', auth());
app.use('/billing/portal', auth());
// /billing/webhook intentionally unprotected — uses Stripe signature verification

// Protected routes
app.route('/cards', cardsRoutes);
app.route('/assets', assetsRoutes);
app.route('/billing', billingRoutes);
app.route('/usage', usageRoutes);

// 404 handler
app.notFound((c) => {
  return c.json(
    {
      request_id: c.get('requestId'),
      error: 'Not found',
      code: 'NOT_FOUND',
    },
    404
  );
});

export default app;
