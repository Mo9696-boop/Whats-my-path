import type { Content, Lang } from '../engine/types';
import {
  AI_CLAIM_TTL_MS,
  CHECK_VIOLATION,
  DbError,
  FK_VIOLATION,
  INVALID_PARAMETER,
  UNIQUE_VIOLATION,
  UNTRANSLATABLE_CHARACTER,
  INVALID_JSON_BODY,
  hasNul,
  hasLoneSurrogate,
  type Db,
  type SubmissionRow,
} from './db';

// In-memory Db for tests and local dev. Mirrors the Supabase implementation's semantics,
// including the database constraints the API layer relies on.

interface EmailRow {
  email: string;
  consent_text: string;
  consent_at: string;
  lang: Lang;
  submission_id: string | null;
  unsubscribe_token: string;
  unsubscribed_at: string | null;
}

const clone = <T>(v: T): T => structuredClone(v);
const SCALAR_DIMS = ['field', 'edu', 'satisfaction', 'location'] as const;
const ARRAY_DIMS = ['goals', 'cats'] as const;

/** memoryDb plus test-only inspection of state the Db interface doesn't expose. */
export interface MemoryDb extends Db {
  inspectAiUsageCount(submissionId: string): number;
  inspectMetrics(): Record<string, number>;
  inspectEmails(): { email: string; submission_id: string | null; unsubscribed: boolean; unsubscribe_token: string }[];
}

export function memoryDb(seed: Content): MemoryDb {
  const content = clone(seed);
  const submissions = new Map<string, SubmissionRow>();
  const emails: EmailRow[] = [];
  const aiUsage: { submission_id: string }[] = [];
  const metrics: Record<string, number> = {};
  let rateLimits: { bucket: string; key_hash: string; at: number }[] = [];

  // mirrors the submission_id foreign keys on ai_usage and email_signups
  const requireSubmission = (id: string | null, what: string) => {
    if (id !== null && !submissions.has(id)) {
      throw new DbError(`db.${what}: submission ${id} does not exist (${FK_VIOLATION})`, FK_VIOLATION);
    }
  };

  const byPublic = (t: string) => [...submissions.values()].find((s) => s.public_token === t);

  return {
    async loadContent(quizId) {
      if (content.quiz.id !== quizId) return null;
      const c = clone(content);
      c.careers = c.careers.filter((j) => j.published);
      return c;
    },

    async getCareer(id) {
      const j = content.careers.find((c) => c.id === id && c.published);
      return j ? clone(j) : null;
    },

    async insertSubmission(row) {
      for (const s of submissions.values()) {
        if (s.public_token === row.public_token || s.delete_token === row.delete_token) {
          throw new DbError('db.insertSubmission: duplicate token', UNIQUE_VIOLATION);
        }
      }
      if (row.free_text !== null && hasNul(row.free_text)) {
        throw new DbError('db.insertSubmission: unsupported Unicode escape sequence', UNTRANSLATABLE_CHARACTER);
      }
      if (row.free_text !== null && hasLoneSurrogate(row.free_text)) {
        throw new DbError('db.insertSubmission: Empty or invalid json', INVALID_JSON_BODY);
      }
      if (row.free_text !== null && [...row.free_text].length > 600) throw new DbError('db.insertSubmission: free_text too long', CHECK_VIOLATION);
      const full: SubmissionRow = {
        ...clone(row),
        id: crypto.randomUUID(),
        analysis_source: 'template',
        analysis: null,
        ai_started_at: null,
        created_at: new Date().toISOString(),
      };
      submissions.set(full.id, full);
      return clone(full);
    },

    async getSubmissionByPublicToken(token) {
      const s = byPublic(token);
      return s ? clone(s) : null;
    },

    async getSubmissionByOwnerKey(key) {
      const s = [...submissions.values()].find((x) => x.delete_token === key);
      return s ? clone(s) : null;
    },

    async updateSubmission(id, patch) {
      const s = submissions.get(id);
      if (!s) return;
      if (patch.public_token && byPublic(patch.public_token)) throw new DbError('db.updateSubmission: duplicate token', UNIQUE_VIOLATION);
      Object.assign(s, clone(patch));
    },

    async deleteSubmissionByDeleteToken(token) {
      const s = [...submissions.values()].find((x) => x.delete_token === token);
      if (!s) return false;
      submissions.delete(s.id);
      for (let i = emails.length - 1; i >= 0; i--) if (emails[i].submission_id === s.id) emails.splice(i, 1);
      for (let i = aiUsage.length - 1; i >= 0; i--) if (aiUsage[i].submission_id === s.id) aiUsage.splice(i, 1);
      return true;
    },

    async claimAiGeneration(id, now) {
      // no await between check and write: atomic with respect to other callers
      const s = submissions.get(id);
      if (!s || s.analysis !== null) return false;
      if (s.ai_started_at !== null && Date.parse(s.ai_started_at) >= now.getTime() - AI_CLAIM_TTL_MS) return false;
      s.ai_started_at = now.toISOString();
      return true;
    },

    async saveAiAnalysis(id, analysis) {
      const s = submissions.get(id);
      if (!s) return;
      s.analysis = clone(analysis);
      s.analysis_source = 'ai';
    },

    async logAiUsage(u) {
      requireSubmission(u.submission_id, 'logAiUsage');
      aiUsage.push(clone(u));
    },

    async statsCounts(dim) {
      const counts = new Map<string, number>();
      const add = (b: unknown) => {
        if (typeof b === 'string') counts.set(b, (counts.get(b) ?? 0) + 1);
      };
      const all = [...submissions.values()];
      if (dim === 'profile') all.forEach((s) => add(s.profile_type));
      else if ((SCALAR_DIMS as readonly string[]).includes(dim))
        all.forEach((s) => add((s.answers as unknown as Record<string, unknown>)[dim]));
      else if ((ARRAY_DIMS as readonly string[]).includes(dim))
        all.forEach((s) => {
          const v = (s.answers as unknown as Record<string, unknown>)[dim];
          if (Array.isArray(v)) v.forEach(add);
        });
      else throw new DbError(`db.statsCounts: unknown dimension ${dim}`, INVALID_PARAMETER);
      return [...counts].map(([bucket, n]) => ({ bucket, n }));
    },

    async upsertEmail(e) {
      const email = e.email.trim().toLowerCase();
      if (emails.some((x) => x.email === email)) return 'exists';
      requireSubmission(e.submission_id, 'upsertEmail');
      if (emails.some((x) => x.unsubscribe_token === e.unsubscribe_token)) throw new DbError('db.upsertEmail: duplicate token', UNIQUE_VIOLATION);
      emails.push({
        email,
        consent_text: e.consent_text,
        consent_at: new Date().toISOString(),
        lang: e.lang,
        submission_id: e.submission_id,
        unsubscribe_token: e.unsubscribe_token,
        unsubscribed_at: null,
      });
      return 'created';
    },

    async unsubscribe(token) {
      const row = emails.find((x) => x.unsubscribe_token === token);
      if (!row) return false;
      row.unsubscribed_at ??= new Date().toISOString();
      return true;
    },

    async eraseEmail(token) {
      const i = emails.findIndex((x) => x.unsubscribe_token === token);
      if (i < 0) return false;
      emails.splice(i, 1);
      return true;
    },

    async rateLimitHit(bucket, keyHash, windowSec) {
      const at = Date.now();
      rateLimits.push({ bucket, key_hash: keyHash, at });
      const since = at - windowSec * 1000;
      return rateLimits.filter((r) => r.bucket === bucket && r.key_hash === keyHash && r.at > since).length;
    },

    async purgeRateLimits(olderThan) {
      rateLimits = rateLimits.filter((r) => r.at >= olderThan.getTime());
    },

    async anonymizeFreeText(olderThan) {
      let n = 0;
      for (const s of submissions.values()) {
        if ((s.free_text !== null || s.analysis !== null) && Date.parse(s.created_at) < olderThan.getTime()) {
          s.free_text = null;
          s.analysis = null;
          s.analysis_source = 'template';
          n++;
        }
      }
      return n;
    },

    async deleteOldSubmissions(olderThan) {
      const old = [...submissions.values()].filter((s) => Date.parse(s.created_at) < olderThan.getTime());
      for (const s of old) await this.deleteSubmissionByDeleteToken(s.delete_token);
      return old.length;
    },

    async deleteOldEmails(olderThan) {
      const before = emails.length;
      for (let i = emails.length - 1; i >= 0; i--) if (Date.parse(emails[i].consent_at) < olderThan.getTime()) emails.splice(i, 1);
      return before - emails.length;
    },

    async countOverdue(textBefore, rowsBefore) {
      const all = [...submissions.values()];
      const older = (at: string, d: Date) => Date.parse(at) < d.getTime();
      return (
        all.filter((s) => (s.free_text !== null || s.analysis !== null) && older(s.created_at, textBefore)).length +
        all.filter((s) => older(s.created_at, rowsBefore)).length +
        emails.filter((e) => older(e.consent_at, rowsBefore)).length
      );
    },

    async metricHit(name) {
      metrics[name] = (metrics[name] ?? 0) + 1;
    },

    async metricTotals(names) {
      return Object.fromEntries(names.filter((n) => metrics[n]).map((n) => [n, metrics[n]]));
    },

    async ping() {},

    inspectMetrics() {
      return { ...metrics };
    },

    inspectEmails() {
      return emails.map((e) => ({ email: e.email, submission_id: e.submission_id, unsubscribed: e.unsubscribed_at !== null, unsubscribe_token: e.unsubscribe_token }));
    },

    inspectAiUsageCount(submissionId) {
      return aiUsage.filter((u) => u.submission_id === submissionId).length;
    },
  };
}
