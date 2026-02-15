import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { generateRoutes } from './generate';
import { enhanceRoutes } from './enhance';

export const cardsRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

cardsRoutes.route('/', generateRoutes);
cardsRoutes.route('/', enhanceRoutes);
