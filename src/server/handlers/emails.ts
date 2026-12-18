import type { Lang } from '../../engine/types';
import { DbError, FK_VIOLATION, isStorableText } from '../db';
import { error, json, readJson } from '../http';
import { isTokenShaped, newToken } from '../tokens';
import { rateLimit } from '../ratelimit';
import type { Deps } from './deps';
import type { Params } from './content';

const EMAIL_LIMIT_PER_HOUR = 5;
const EMAIL_MAX = 254;
const CONSENT_TEXT_MAX = 1000; // code points
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BODY_KEYS = new Set(['email', 'consent', 'consent_text', 'lang', 'public_token', 'website']);

const invalid = () => error('invalid_request', 'request is invalid', 400);
const notFound = () => error('not_found', 'not found', 404);
// New, duplicate and honeypot signups must be indistinguishable to the client.
const accepted = () => json({ ok: true });

/** Any thrown error (DbError included) becomes a generic JSON 500; its message is never sent to the client. */
async function guarded(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch {
    return error('internal', 'Something went wrong', 500);
  }
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function paramToken(params: Params): string | null {
  const v = params.token;
  return typeof v === 'string' && isTokenShaped(v) ? v : null;
}

export function signup(req: Request, deps: Deps): Promise<Response> {
  return guarded(() => signupInner(req, deps));
}

async function signupInner(req: Request, deps: Deps): Promise<Response> {
  // rate limit first: a 429 must not depend on whether the body is valid
  if (!(await rateLimit(deps, req, 'email', EMAIL_LIMIT_PER_HOUR))) {
    return error('rate_limited', 'too many attempts, try again later', 429);
  }

  const body = await readJson(req);
  if (!isPlainObject(body)) return invalid();
  if (Object.keys(body).some((k) => !BODY_KEYS.has(k))) return invalid();

  // honeypot: a bot-filled field gets the normal success response and nothing is stored
  if (body.website !== undefined && body.website !== null && body.website !== '') return accepted();

  if (body.consent !== true) return invalid();

  if (typeof body.email !== 'string') return invalid();
  const email = body.email.trim().toLowerCase();
  if (email.length > EMAIL_MAX || !isStorableText(email) || !EMAIL_RE.test(email)) return invalid();

  if (typeof body.consent_text !== 'string') return invalid();
  const consentText = body.consent_text.trim();
  if (consentText === '' || !isStorableText(consentText) || [...consentText].length > CONSENT_TEXT_MAX) return invalid();

  let lang: Lang = 'fr';
  if (body.lang !== undefined) {
    if (body.lang !== 'en' && body.lang !== 'fr') return invalid();
    lang = body.lang;
  }

  if (body.public_token !== undefined && body.public_token !== null && typeof body.public_token !== 'string') {
    return invalid();
  }

  // an unknown or malformed public_token is ignored, never an error: it must not reveal what exists
  let submissionId: string | null = null;
  if (typeof body.public_token === 'string' && isTokenShaped(body.public_token)) {
    submissionId = (await deps.db.getSubmissionByPublicToken(body.public_token))?.id ?? null;
  }

  const row = (submission_id: string | null) => ({
    email,
    consent_text: consentText,
    lang,
    submission_id,
    unsubscribe_token: newToken(),
  });
  try {
    await deps.db.upsertEmail(row(submissionId));
  } catch (e) {
    // the submission was deleted between lookup and insert: store the signup unlinked
    if (submissionId !== null && e instanceof DbError && e.code === FK_VIOLATION) {
      await deps.db.upsertEmail(row(null));
    } else {
      throw e;
    }
  }
  return accepted();
}

export function unsubscribe(req: Request, deps: Deps, params: Params): Promise<Response> {
  return guarded(async () => {
    const token = paramToken(params);
    if (!token) return notFound();
    if (!(await deps.db.unsubscribe(token))) return notFound();
    return json({ unsubscribed: true });
  });
}

export function erase(req: Request, deps: Deps, params: Params): Promise<Response> {
  return guarded(async () => {
    const token = paramToken(params);
    if (!token) return notFound();
    if (!(await deps.db.eraseEmail(token))) return notFound();
    return json({ erased: true });
  });
}
