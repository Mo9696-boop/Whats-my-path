import type { Env } from '../../../src/server/env';
import { careerById } from '../../../src/server/handlers/content';
import { makeDeps } from '../../../src/server/make-deps';

export const onRequestGet: PagesFunction<Env> = (ctx) => careerById(ctx.request, makeDeps(ctx.env), ctx.params);
