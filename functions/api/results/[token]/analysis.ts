import type { Env } from '../../../../src/server/env';
import { generateAnalysis } from '../../../../src/server/handlers/analysis';
import { makeDeps } from '../../../../src/server/make-deps';

export const onRequestPost: PagesFunction<Env> = (ctx) => generateAnalysis(ctx.request, makeDeps(ctx.env), ctx.params);
