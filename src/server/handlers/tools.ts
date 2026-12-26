import type { Lang } from '../../engine/types';
import { safeReason } from '../ai/provider';
import type { AiTask } from '../ai/task';
import { applyCheck, cvCheckTask, cvLineTask, interviewTask, redact, type CvLine } from '../ai/tool-tasks';
import { knownReading, matchCv, type AdReading } from '../ai/cv-match';
import { isCareerId } from '../career-sheet';
import { error, forbiddenOrigin, guarded, json, readJson, unsupportedMediaType } from '../http';
import { globalLimit, rateLimit } from '../ratelimit';
import { count } from '../metrics';
import type { Deps } from './deps';
import type { Params } from './content';

export const TOOLS_LIMIT_PER_HOUR = 30; // per network address: a class or a laboratory can share one
export const LIMITS = { adMin: 200, ad: 6000, cvMin: 200, cv: 10000, profile: 2000, lineMin: 15, line: 800, target: 120 } as const;
const MAX_BYTES = 80_000;

const invalid = (field: string) => error('invalid_input', field, 400);

/** Text of the right length, contact details removed; null otherwise. */
function clean(v: unknown, min: number, max: number): string | null {
  if (v === undefined && min === 0) return '';
  if (typeof v !== 'string') return null;
  const s = v.replace(/\r\n?/g, '\n').trim();
  return s.length < min || s.length > max ? null : redact(s);
}

/** POST /api/tools/{offre|cv|entretien}. Nothing received here is stored or logged. */
export function runTool(req: Request, deps: Deps, params: Params): Promise<Response> {
  return guarded('tools.run', () => runToolInner(req, deps, params));
}

async function runToolInner(req: Request, deps: Deps, params: Params): Promise<Response> {
  const refused = forbiddenOrigin(req) ?? unsupportedMediaType(req);
  if (refused) return refused;
  if (params.tool !== 'offre' && params.tool !== 'cv' && params.tool !== 'entretien') return error('not_found', 'unknown tool', 404);

  const body = await readJson(req, MAX_BYTES);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid('body');
  const b = body as Record<string, unknown>;
  const lang: Lang = b.lang === 'en' ? 'en' : 'fr';

  let task: AiTask<unknown> | null = null;
  let match: { ad: string; cv: string; known?: AdReading } | null = null;
  let line: string | null = null;
  if (params.tool === 'offre') {
    const ad = clean(b.ad, LIMITS.adMin, LIMITS.ad);
    if (ad === null) return invalid('ad');
    const text = clean(b.cv, LIMITS.cvMin, LIMITS.cv);
    if (text === null) return invalid('cv');
    match = { ad, cv: text, known: knownReading(b.reading, lang, ad) };
  } else if (params.tool === 'cv') {
    line = clean(b.line, LIMITS.lineMin, LIMITS.line);
    if (line === null) return invalid('line');
    const target = clean(b.target, 0, LIMITS.target);
    if (target === null) return invalid('target');
    task = cvLineTask({ lang, line, target });
  } else {
    const profile = clean(b.profile, 0, LIMITS.profile);
    if (profile === null) return invalid('profile');
    const sheet = isCareerId(b.career) ? await deps.careerSheet?.(b.career) : null;
    if (!sheet) return invalid('career');
    task = interviewTask({ lang, sheet, profile });
  }

  if (!deps.tools) return error('unavailable', 'AI is off', 503);
  if (!(await rateLimit(deps, req, 'tools', TOOLS_LIMIT_PER_HOUR))) return error('rate_limited', 'too many requests', 429);
  if (!(await globalLimit(deps, 'tools'))) {
    await count(deps, req, 'ai_capped');
    return error('unavailable', 'daily AI limit reached', 503);
  }
  try {
    if (match) {
      const { result, reading } = await matchCv(deps.tools, { lang, ...match });
      await count(deps, req, 'tool_ok');
      return json({ result, reading });
    }
    const { value } = await deps.tools.run(task!);
    if (line === null) {
      await count(deps, req, 'tool_ok');
      return json({ result: value });
    }
    // a line nobody could check is not shown: the check failing fails the request
    const cv = value as CvLine;
    const check = await deps.tools.run(cvCheckTask({ line, versions: cv.versions.map((v) => v.line) }));
    await count(deps, req, 'tool_ok');
    return json({ result: applyCheck(cv, check.value.added) });
  } catch (e) {
    await count(deps, req, 'tool_fail');
    console.error('[tools.ai] failed:', safeReason(e));
    return error('unavailable', 'AI did not answer', 503);
  }
}
