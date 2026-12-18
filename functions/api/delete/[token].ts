import type { Env } from '../../../src/server/env';
import { deleteResult } from '../../../src/server/handlers/submissions';
import { makeDeps } from '../../../src/server/make-deps';

export const onRequestPost: PagesFunction<Env> = (ctx) => deleteResult(ctx.request, makeDeps(ctx.env), ctx.params);
