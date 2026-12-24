import type { Env } from '../../src/server/env';
import { event } from '../../src/server/handlers/event';
import { makeDeps } from '../../src/server/make-deps';

export const onRequestPost: PagesFunction<Env> = (ctx) => event(ctx.request, makeDeps(ctx.env));
