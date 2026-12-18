import type { Env } from '../../src/server/env';
import { submit } from '../../src/server/handlers/submissions';
import { makeDeps } from '../../src/server/make-deps';

export const onRequestPost: PagesFunction<Env> = (ctx) => submit(ctx.request, makeDeps(ctx.env));
