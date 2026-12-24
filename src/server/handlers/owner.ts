import type { Lang } from '../../engine/types';
import { validateAnswers } from '../../engine/validate';
import { buildResult } from '../../engine/result';
import countries from '../../../content/countries.json';
import { error, forbiddenOrigin, guarded, json, readJson, unsupportedMediaType } from '../http';
import { isTokenShaped, newToken } from '../tokens';
import { rateLimit } from '../ratelimit';
import { loadContentCached } from '../memo';
import type { Deps } from './deps';
import { resultBody } from './submissions';

const OWNER_LIMIT_PER_HOUR = 120;
const BODY_KEYS = new Set(['key', 'action', 'lang', 'target', 'answers']);

/**
 * POST /api/owner { key, action }: what only the person who took the assessment may do with a result.
 * The key is the submission's delete_token. It travels in the body, never in a URL, and no read-only link reveals it.
 *  open    the result with its answers, to resume on another visit or device
 *  refine  new answers: the ranking is computed again in the same result, the AI text of the old one is dropped
 *  relink  a new read-only link: the previous one stops working
 *  delete  the result, its e-mail address and its usage log
 */
export function owner(req: Request, deps: Deps): Promise<Response> {
  return guarded('owner', () => ownerInner(req, deps));
}

async function ownerInner(req: Request, deps: Deps): Promise<Response> {
  const refused = forbiddenOrigin(req) ?? unsupportedMediaType(req);
  if (refused) return refused;
  if (!(await rateLimit(deps, req, 'owner', OWNER_LIMIT_PER_HOUR))) return error('rate_limited', 'too many requests, try again later', 429);

  const body = (await readJson(req)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((k) => !BODY_KEYS.has(k))) {
    return error('invalid_request', 'request is invalid', 400);
  }
  const key = typeof body.key === 'string' && isTokenShaped(body.key) ? body.key : null;
  const row = key ? await deps.db.getSubmissionByOwnerKey(key) : null;
  if (!key || !row) return error('not_found', 'result not found', 404);
  const lang: Lang = body.lang === 'en' ? 'en' : 'fr';

  switch (body.action) {
    case 'open':
      return json({ ...(await resultBody(row, deps, lang, body.target)), public_token: row.public_token, answers: row.answers });
    case 'refine': {
      const content = await loadContentCached(deps, row.quiz_id);
      if (!content) return error('unavailable', 'content unavailable', 503);
      const v = validateAnswers(body.answers, content, countries);
      if (!v.ok) return error('invalid_answers', 'answers are invalid', 400);
      const { snapshot, profileId, scores } = buildResult(v.answers, content, lang);
      const patch = {
        answers: v.answers,
        quiz_version: content.quiz.version,
        profile_type: profileId,
        career_scores: scores,
        result_snapshot: snapshot,
        lang,
        analysis: null,
        analysis_source: 'template' as const,
        ai_started_at: null,
      };
      await deps.db.updateSubmission(row.id, patch);
      return json({ ...(await resultBody({ ...row, ...patch }, deps, lang)), public_token: row.public_token, answers: v.answers });
    }
    case 'relink': {
      const public_token = newToken();
      await deps.db.updateSubmission(row.id, { public_token });
      return json({ public_token });
    }
    case 'delete':
      await deps.db.deleteSubmissionByDeleteToken(key);
      return json({ deleted: true });
    default:
      return error('invalid_request', 'unknown action', 400);
  }
}
