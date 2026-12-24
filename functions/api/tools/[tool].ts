import type { Env } from '../../../src/server/env';
import { runTool } from '../../../src/server/handlers/tools';
import { makeDeps } from '../../../src/server/make-deps';

export const onRequestPost: PagesFunction<Env> = (ctx) => runTool(ctx.request, makeDeps(ctx.env), ctx.params);
