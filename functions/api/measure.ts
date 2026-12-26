import type { Env } from '../../src/server/env';
import { measure } from '../../src/server/handlers/measure';
import { makeDeps } from '../../src/server/make-deps';

export const onRequestGet: PagesFunction<Env> = (ctx) => measure(ctx.request, makeDeps(ctx.env));
