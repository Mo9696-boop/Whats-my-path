import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AnalysisSections,
  Answers,
  Career,
  Content,
  Lang,
  ProfileType,
  Quiz,
  ResultSnapshot,
  ScoredCareer,
} from '../engine/types';
import type { Env } from './env';

export interface SubmissionRow {
  id: string;
  public_token: string;
  delete_token: string;
  quiz_id: string;
  quiz_version: number;
  answers: Answers;
  free_text: string | null;
  profile_type: string;
  career_scores: ScoredCareer[];
  result_snapshot: ResultSnapshot;
  analysis_source: 'template' | 'ai';
  analysis: AnalysisSections | null;
  ai_started_at: string | null;
  lang: Lang;
  created_at: string;
}

export type NewSubmission = Omit<SubmissionRow, 'id' | 'created_at' | 'analysis' | 'analysis_source' | 'ai_started_at'>;

/** What a change of answers or of link rewrites; a null analysis removes the AI text written for the previous result. */
export type SubmissionPatch = Partial<
  Pick<SubmissionRow, 'public_token' | 'quiz_version' | 'answers' | 'profile_type' | 'career_scores' | 'result_snapshot' | 'lang' | 'analysis' | 'analysis_source' | 'ai_started_at'>
>;

export interface Db {
  loadContent(quizId: string): Promise<Content | null>;
  getCareer(id: string): Promise<Career | null>;
  insertSubmission(row: NewSubmission): Promise<SubmissionRow>;
  getSubmissionByPublicToken(token: string): Promise<SubmissionRow | null>;
  /** delete_token is the owner's key: it opens, updates, re-links and deletes the result. Never derivable from public_token. */
  getSubmissionByOwnerKey(key: string): Promise<SubmissionRow | null>;
  updateSubmission(id: string, patch: SubmissionPatch): Promise<void>;
  deleteSubmissionByDeleteToken(token: string): Promise<boolean>; // cascades email + ai_usage
  claimAiGeneration(id: string, now: Date): Promise<boolean>; // sets ai_started_at only if analysis is null and (ai_started_at is null or older than 2 min); true if this caller won
  saveAiAnalysis(id: string, analysis: AnalysisSections): Promise<void>; // analysis_source='ai'
  logAiUsage(u: { submission_id: string; model: string; input_tokens: number; output_tokens: number; ok: boolean }): Promise<void>;
  statsCounts(dim: string): Promise<{ bucket: string; n: number }[]>;
  upsertEmail(e: {
    email: string;
    consent_text: string;
    lang: Lang;
    submission_id: string | null;
    unsubscribe_token: string;
  }): Promise<'created' | 'exists'>;
  unsubscribe(token: string): Promise<boolean>;
  eraseEmail(token: string): Promise<boolean>;
  rateLimitHit(bucket: string, keyHash: string, windowSec: number): Promise<number>; // inserts a hit, returns hits in window including this one
  purgeRateLimits(olderThan: Date): Promise<void>;
  anonymizeFreeText(olderThan: Date): Promise<number>; // removes the free text, and the AI analysis written from it, from submissions created before olderThan
  deleteOldSubmissions(olderThan: Date): Promise<number>; // cascades email + ai_usage
  deleteOldEmails(olderThan: Date): Promise<number>; // by consent date, linked to a result or not
  /** Rows the three steps above should have cleared: 0 after a successful run. */
  countOverdue(textBefore: Date, rowsBefore: Date): Promise<number>;
  /** Adds one to today's anonymous counter. No identifier is stored. */
  metricHit(name: string): Promise<void>;
  /** All-time totals of these counters. */
  metricTotals(names: string[]): Promise<Record<string, number>>;
  ping(): Promise<void>;
}

/** An AI claim older than this may be retaken (the first attempt is presumed dead). */
export const AI_CLAIM_TTL_MS = 2 * 60_000;

const SUBMISSION_COLS =
  'id,public_token,delete_token,quiz_id,quiz_version,answers,free_text,profile_type,career_scores,result_snapshot,analysis_source,analysis,ai_started_at,lang,created_at';
const CAREER_COLS = 'id,sector,categories,goals,fields,min_stage,max_stage,title,description,published';

/** Postgres SQLSTATE codes surfaced on DbError.code by both implementations. */
export const FK_VIOLATION = '23503';
export const UNIQUE_VIOLATION = '23505';
export const CHECK_VIOLATION = '23514';
export const INVALID_PARAMETER = '22023';
/** Postgres text cannot hold U+0000 (verified on local Supabase: insert fails 22P05). */
export const UNTRANSLATABLE_CHARACTER = '22P05';
/** PostgREST rejects a body with a lone UTF-16 surrogate as invalid JSON (verified on local Supabase). */
export const INVALID_JSON_BODY = 'PGRST102';

export const hasNul = (s: string): boolean => s.includes('\u0000');
export const hasLoneSurrogate = (s: string): boolean =>
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);

/** True if s can be stored in a text column through PostgREST: no NUL and well-formed UTF-16. */
export const isStorableText = (s: string): boolean => !hasNul(s) && !hasLoneSurrogate(s);

/** Error thrown by every Db implementation; code is the Postgres SQLSTATE when there is one. */
export class DbError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'DbError';
  }
}

type Res<T> = { data: T | null; error: { message: string; code?: string } | null };

/** Unwraps a result that may legitimately carry no data (maybeSingle, writes without select). */
function maybe<T>(res: Res<T>, what: string): T | null {
  if (res.error) {
    const { message, code } = res.error;
    throw new DbError(`db.${what}: ${message}${code ? ` (${code})` : ''}`, code || undefined);
  }
  return res.data;
}

/** Unwraps a result that must carry data. */
function check<T>(res: Res<T>, what: string): T {
  const data = maybe(res, what);
  if (data === null) throw new DbError(`db.${what}: no data returned`);
  return data;
}

// Postgres returns timestamptz as '2026-12-18T10:00:00.123+00:00'; normalise to ISO-8601 'Z' form
// so both implementations produce identical rows.
const iso = (t: string | null): string | null => (t === null ? null : new Date(t).toISOString());

function toSubmission(r: Record<string, unknown>): SubmissionRow {
  return {
    ...(r as unknown as SubmissionRow),
    ai_started_at: iso(r.ai_started_at as string | null),
    created_at: iso(r.created_at as string)!,
  };
}

export function supabaseDb(env: Env): Db {
  const sb: SupabaseClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    async loadContent(quizId) {
      const quizRes = await sb
        .from('quizzes')
        .select('id,version,title,definition')
        .eq('id', quizId)
        .order('version', { ascending: false })
        .limit(1);
      const quizRows = check(quizRes, 'loadContent.quiz');
      if (!quizRows.length) return null;
      const q = quizRows[0];

      const [opts, cats, types, careers] = await Promise.all([
        sb.from('options').select('set_id,id,label,descr').order('set_id').order('sort').order('id'),
        sb.from('categories').select('id,label,sub,icon_svg,colors').order('sort').order('id'),
        sb.from('profile_types').select('id,name,tagline,description,color').order('sort').order('id'),
        sb.from('careers').select(CAREER_COLS).eq('published', true).order('sort').order('id'),
      ]);

      const options: Content['options'] = {};
      for (const o of check(opts, 'loadContent.options')) {
        (options[o.set_id] ??= []).push(o.descr === null ? { id: o.id, label: o.label } : { id: o.id, label: o.label, desc: o.descr });
      }

      const quiz: Quiz = { id: q.id, version: q.version, title: q.title, questions: q.definition };
      return {
        quiz,
        options,
        categories: check(cats, 'loadContent.categories'),
        profileTypes: check(types, 'loadContent.profileTypes') as ProfileType[],
        careers: check(careers, 'loadContent.careers') as Career[],
      };
    },

    async getCareer(id) {
      const res = await sb.from('careers').select(CAREER_COLS).eq('id', id).eq('published', true).maybeSingle();
      return maybe(res, 'getCareer') as Career | null;
    },

    async insertSubmission(row) {
      const res = await sb.from('submissions').insert(row).select(SUBMISSION_COLS).single();
      return toSubmission(check(res, 'insertSubmission'));
    },

    async getSubmissionByPublicToken(token) {
      const res = await sb.from('submissions').select(SUBMISSION_COLS).eq('public_token', token).maybeSingle();
      const r = maybe(res, 'getSubmissionByPublicToken');
      return r ? toSubmission(r) : null;
    },

    async getSubmissionByOwnerKey(key) {
      const res = await sb.from('submissions').select(SUBMISSION_COLS).eq('delete_token', key).maybeSingle();
      const r = maybe(res, 'getSubmissionByOwnerKey');
      return r ? toSubmission(r) : null;
    },

    async updateSubmission(id, patch) {
      maybe(await sb.from('submissions').update(patch).eq('id', id), 'updateSubmission');
    },

    async deleteSubmissionByDeleteToken(token) {
      // email_signups and ai_usage rows go with it via ON DELETE CASCADE
      const res = await sb.from('submissions').delete().eq('delete_token', token).select('id');
      return check(res, 'deleteSubmissionByDeleteToken').length > 0;
    },

    async claimAiGeneration(id, now) {
      // One conditional UPDATE … RETURNING: under concurrency Postgres row-locks and re-checks the
      // WHERE clause, so only one caller sees the row come back.
      const stale = new Date(now.getTime() - AI_CLAIM_TTL_MS).toISOString();
      const res = await sb
        .from('submissions')
        .update({ ai_started_at: now.toISOString() })
        .eq('id', id)
        .is('analysis', null)
        .or(`ai_started_at.is.null,ai_started_at.lt."${stale}"`)
        .select('id');
      return check(res, 'claimAiGeneration').length === 1;
    },

    async saveAiAnalysis(id, analysis) {
      const res = await sb.from('submissions').update({ analysis, analysis_source: 'ai' }).eq('id', id);
      maybe(res, 'saveAiAnalysis');
    },

    async logAiUsage(u) {
      maybe(await sb.from('ai_usage').insert(u), 'logAiUsage');
    },

    async statsCounts(dim) {
      const res = await sb.rpc('stats_counts', { dim });
      const rows = check(res, 'statsCounts') as { bucket: string; n: number | string }[];
      return rows.map((r) => ({ bucket: r.bucket, n: Number(r.n) }));
    },

    async upsertEmail(e) {
      // INSERT … ON CONFLICT (email) DO NOTHING RETURNING id: a row back means we created it.
      const res = await sb
        .from('email_signups')
        .upsert(
          {
            email: e.email.trim().toLowerCase(),
            consent_text: e.consent_text,
            consent_at: new Date().toISOString(),
            lang: e.lang,
            submission_id: e.submission_id,
            unsubscribe_token: e.unsubscribe_token,
          },
          { onConflict: 'email', ignoreDuplicates: true },
        )
        .select('id');
      return check(res, 'upsertEmail').length ? 'created' : 'exists';
    },

    async unsubscribe(token) {
      // keep the first unsubscribe time; a repeat click on a valid link still succeeds
      const upd = await sb
        .from('email_signups')
        .update({ unsubscribed_at: new Date().toISOString() })
        .eq('unsubscribe_token', token)
        .is('unsubscribed_at', null)
        .select('id');
      if (check(upd, 'unsubscribe').length) return true;
      const found = await sb.from('email_signups').select('id').eq('unsubscribe_token', token).maybeSingle();
      return maybe(found, 'unsubscribe.lookup') !== null;
    },

    async eraseEmail(token) {
      const res = await sb.from('email_signups').delete().eq('unsubscribe_token', token).select('id');
      return check(res, 'eraseEmail').length > 0;
    },

    async rateLimitHit(bucket, keyHash, windowSec) {
      const ins = await sb
        .from('rate_limits')
        .insert({ bucket, key_hash: keyHash })
        .select('created_at')
        .single();
      // measure the window against the database clock (the hit's own timestamp), not ours
      const at = Date.parse(check(ins, 'rateLimitHit.insert').created_at);
      const since = new Date(at - windowSec * 1000).toISOString();
      const res = await sb
        .from('rate_limits')
        .select('*', { count: 'exact', head: true })
        .eq('bucket', bucket)
        .eq('key_hash', keyHash)
        .gt('created_at', since);
      maybe(res, 'rateLimitHit.count');
      return res.count ?? 0;
    },

    async purgeRateLimits(olderThan) {
      maybe(await sb.from('rate_limits').delete().lt('created_at', olderThan.toISOString()), 'purgeRateLimits');
    },

    async anonymizeFreeText(olderThan) {
      const res = await sb
        .from('submissions')
        .update({ free_text: null, analysis: null, analysis_source: 'template' })
        .lt('created_at', olderThan.toISOString())
        .or('free_text.not.is.null,analysis.not.is.null')
        .select('id');
      return check(res, 'anonymizeFreeText').length;
    },

    async deleteOldSubmissions(olderThan) {
      const res = await sb.from('submissions').delete().lt('created_at', olderThan.toISOString()).select('id');
      return check(res, 'deleteOldSubmissions').length;
    },

    async deleteOldEmails(olderThan) {
      const res = await sb.from('email_signups').delete().lt('consent_at', olderThan.toISOString()).select('id');
      return check(res, 'deleteOldEmails').length;
    },

    async countOverdue(textBefore, rowsBefore) {
      const head = { count: 'exact', head: true } as const;
      const [texts, rows, emails] = await Promise.all([
        sb.from('submissions').select('id', head).lt('created_at', textBefore.toISOString()).or('free_text.not.is.null,analysis.not.is.null'),
        sb.from('submissions').select('id', head).lt('created_at', rowsBefore.toISOString()),
        sb.from('email_signups').select('id', head).lt('consent_at', rowsBefore.toISOString()),
      ]);
      return [texts, rows, emails].reduce((n, r) => {
        maybe(r, 'countOverdue');
        return n + (r.count ?? 0);
      }, 0);
    },

    async metricHit(name) {
      maybe(await sb.rpc('metric_hit', { metric: name }), 'metricHit');
    },

    async metricTotals(names) {
      const out: Record<string, number> = {};
      const PAGE = 1000; // PostgREST returns at most 1000 rows
      for (let from = 0; ; from += PAGE) {
        const rows = (maybe(
          await sb.from('metrics').select('name,n').in('name', names).order('day').order('name').range(from, from + PAGE - 1),
          'metricTotals',
        ) ?? []) as { name: string; n: number }[];
        for (const r of rows) out[r.name] = (out[r.name] ?? 0) + Number(r.n);
        if (rows.length < PAGE) return out;
      }
    },

    async ping() {
      maybe(await sb.from('quizzes').select('id', { head: true, count: 'exact' }).limit(1), 'ping');
    },
  };
}
