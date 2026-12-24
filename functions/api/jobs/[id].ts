import type { Env } from '../../../src/server/env';
import { careerJobs } from '../../../src/server/handlers/jobs';
import { makeDeps } from '../../../src/server/make-deps';

export const onRequestGet: PagesFunction<Env> = (ctx) => careerJobs(ctx.request, makeDeps(ctx.env), ctx.params);
