import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { generateRoutes } from './generate';
import { enhanceRoutes } from './enhance';
import { libraryRoutes } from './library';
import { importRoutes } from './import';
import { deckIndexRoutes } from './deck-index';

export const cardsRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

cardsRoutes.route('/', generateRoutes);
cardsRoutes.route('/', enhanceRoutes);
cardsRoutes.route('/', libraryRoutes);
cardsRoutes.route('/', importRoutes);
cardsRoutes.route('/', deckIndexRoutes);
