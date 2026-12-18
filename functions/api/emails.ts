import type { Env } from '../../src/server/env';
import { signup } from '../../src/server/handlers/emails';
import { makeDeps } from '../../src/server/make-deps';

export const onRequestPost: PagesFunction<Env> = (ctx) => signup(ctx.request, makeDeps(ctx.env));
