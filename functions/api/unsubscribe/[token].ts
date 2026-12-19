import type { Env } from '../../../src/server/env';
import { unsubscribe } from '../../../src/server/handlers/emails';
import { makeDeps } from '../../../src/server/make-deps';

export const onRequestGet: PagesFunction<Env> = (ctx) => unsubscribe(ctx.request, makeDeps(ctx.env), ctx.params);
