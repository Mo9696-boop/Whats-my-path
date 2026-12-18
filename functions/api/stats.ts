import type { Env } from '../../src/server/env';
import { stats } from '../../src/server/handlers/stats';
import { makeDeps } from '../../src/server/make-deps';

export const onRequestGet: PagesFunction<Env> = (ctx) => stats(ctx.request, makeDeps(ctx.env));
