import type { Env } from '../../../src/server/env';
import { getResult } from '../../../src/server/handlers/submissions';
import { makeDeps } from '../../../src/server/make-deps';

export const onRequestGet: PagesFunction<Env> = (ctx) => getResult(ctx.request, makeDeps(ctx.env), ctx.params);
