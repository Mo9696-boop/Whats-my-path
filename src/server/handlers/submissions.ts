import type { Lang } from '../../engine/types';
import { validateAnswers } from '../../engine/validate';
import { buildResult } from '../../engine/result';
import countries from '../../../content/countries.json';
import { error, forbiddenOrigin, guarded, json, readJson, unsupportedMediaType } from '../http';
import { isTokenShaped, newToken } from '../tokens';
import { isStorableText } from '../db';
import { rateLimit } from '../ratelimit';
import { loadContentCached } from '../memo';
import type { Deps } from './deps';
import type { Params } from './content';

const SUBMIT_LIMIT_PER_HOUR = 10;
const FREE_TEXT_MAX = 600; // code points, matching the char_length check in the database
const BODY_KEYS = new Set(['quiz', 'lang', 'answers', 'free_text']);

// Error bodies stay short and never echo the submitted values or validation internals.
const invalid = () => error('invalid_answers', 'submission is invalid', 400);
const notFound = () => error('not_found', 'result not found', 404);

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function paramToken(params: Params): string | null {
  const v = params.token;
  return typeof v === 'string' && isTokenShaped(v) ? v : null;
}

// AI is available only when a provider was actually built (AI_ENABLED alone is not enough: key/model may be missing)
const aiEnabled = (deps: Deps) => deps.ai !== null;

export function submit(req: Request, deps: Deps): Promise<Response> {
  return guarded('submissions.submit', () => submitInner(req, deps));
}

async function submitInner(req: Request, deps: Deps): Promise<Response> {
  const refused = forbiddenOrigin(req) ?? unsupportedMediaType(req);
  if (refused) return refused;
  // rate limit first: a 429 must not depend on whether the body is valid
  if (!(await rateLimit(deps, req, 'submit', SUBMIT_LIMIT_PER_HOUR))) {
    return error('rate_limited', 'too many submissions, try again later', 429);
  }

  const body = await readJson(req);
  if (!isPlainObject(body)) return invalid();
  if (Object.keys(body).some((k) => !BODY_KEYS.has(k))) return invalid();
  if (body.quiz !== 'diagnostic') return invalid();

  let lang: Lang = 'fr';
  if (body.lang !== undefined) {
    if (body.lang !== 'en' && body.lang !== 'fr') return invalid();
    lang = body.lang;
  }

  let freeText: string | null = null;
  if (body.free_text !== undefined && body.free_text !== null) {
    if (typeof body.free_text !== 'string') return invalid();
    const trimmed = body.free_text.trim();
    if (!isStorableText(trimmed)) return invalid();
    if ([...trimmed].length > FREE_TEXT_MAX) return invalid();
    freeText = trimmed === '' ? null : trimmed;
  }

  const content = await loadContentCached(deps, body.quiz);
  if (!content) return error('unavailable', 'content unavailable', 503);

  const v = validateAnswers(body.answers, content, countries);
  if (!v.ok) return invalid();

  const { snapshot, profileId, scores } = buildResult(v.answers, content, lang);
  const row = await deps.db.insertSubmission({
    public_token: newToken(),
    delete_token: newToken(),
    quiz_id: content.quiz.id,
    quiz_version: content.quiz.version,
    answers: v.answers,
    free_text: freeText,
    profile_type: profileId,
    career_scores: scores,
    result_snapshot: snapshot,
    lang,
  });

  return json(
    {
      public_token: row.public_token,
      delete_token: row.delete_token,
      result: row.result_snapshot,
      ai_available: freeText !== null && aiEnabled(deps),
    },
    201,
  );
}

export function getResult(req: Request, deps: Deps, params: Params): Promise<Response> {
  return guarded('submissions.get', () => getResultInner(req, deps, params));
}

async function getResultInner(_req: Request, deps: Deps, params: Params): Promise<Response> {
  const token = paramToken(params);
  if (!token) return notFound();
  const row = await deps.db.getSubmissionByPublicToken(token);
  if (!row) return notFound();
  // never return the delete token, the answers or the free text
  return json({
    result: row.result_snapshot,
    analysis_source: row.analysis_source,
    analysis: row.analysis,
    ai_available: row.free_text !== null && row.analysis === null && aiEnabled(deps),
  });
}

export function deleteResult(req: Request, deps: Deps, params: Params): Promise<Response> {
  return guarded('submissions.delete', () => deleteResultInner(req, deps, params));
}

async function deleteResultInner(req: Request, deps: Deps, params: Params): Promise<Response> {
  const refused = forbiddenOrigin(req);
  if (refused) return refused;
  const token = paramToken(params);
  if (!token) return notFound();
  if (!(await deps.db.deleteSubmissionByDeleteToken(token))) return notFound();
  return json({ deleted: true });
}
