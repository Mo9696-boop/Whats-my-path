import type { Env } from '../../../../src/server/env';
import { erase } from '../../../../src/server/handlers/emails';
import { makeDeps } from '../../../../src/server/make-deps';

export const onRequestPost: PagesFunction<Env> = (ctx) => erase(ctx.request, makeDeps(ctx.env), ctx.params);
