import type { Env } from '../../src/server/env';
import { offers } from '../../src/server/handlers/offers';
import { makeDeps } from '../../src/server/make-deps';

export const onRequestGet: PagesFunction<Env> = (ctx) => offers(ctx.request, makeDeps(ctx.env));
