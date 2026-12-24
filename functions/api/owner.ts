import type { Env } from '../../src/server/env';
import { owner } from '../../src/server/handlers/owner';
import { makeDeps } from '../../src/server/make-deps';

export const onRequestPost: PagesFunction<Env> = (ctx) => owner(ctx.request, makeDeps(ctx.env));
