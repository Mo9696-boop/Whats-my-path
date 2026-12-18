import type { Env } from '../../../src/server/env';
import { content } from '../../../src/server/handlers/content';
import { makeDeps } from '../../../src/server/make-deps';

export const onRequestGet: PagesFunction<Env> = (ctx) => content(ctx.request, makeDeps(ctx.env), ctx.params);
