import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { requestId } from './middleware/requestId';
import { contentSize } from './middleware/contentSize';
import { errorHandler } from './middleware/errorHandler';
import { auth } from './middleware/auth';
import { healthRoutes } from './routes/health';
import { authRoutes } from './routes/auth';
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

// Auth middleware for protected routes (future phases)
app.use('/cards/*', auth());
app.use('/assets/*', auth());
app.use('/export/*', auth());
app.use('/usage/*', auth());
app.use('/billing/*', auth());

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
