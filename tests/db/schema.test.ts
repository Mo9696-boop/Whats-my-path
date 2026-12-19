import { describe, it, expect, afterAll } from 'vitest';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const serviceKey = process.env.SUPABASE_TEST_SERVICE_KEY;

const TABLES = [
  'submissions',
  'email_signups',
  'ai_usage',
  'rate_limits',
  'quizzes',
  'careers',
  'categories',
  'profile_types',
  'options',
  'sectors',
];

// DDL can't go through supabase-js, so privilege-default checks run psql inside the local
// Supabase db container (name from supabase/config.jsonc project_id; overridable).
const dbContainer = process.env.SUPABASE_TEST_DB_CONTAINER ?? 'supabase_db_whats_my_path';
const psql = (sql: string) =>
  execFileSync('docker', ['exec', '-i', dbContainer, 'psql', '-U', 'postgres', '-tA', '-v', 'ON_ERROR_STOP=1'], {
    input: sql,
    encoding: 'utf8',
  });

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const token = () => randomBytes(24).toString('base64url');

describe.skipIf(!url)('database schema (local Supabase)', () => {
  // describe bodies run even when skipped, so only build clients when configured
  const anon = url ? createClient(url, anonKey!, opts) : (null as never);
  const admin = url ? createClient(url, serviceKey!, opts) : (null as never);
  const created: string[] = [];

  async function insertSubmission(overrides: Record<string, unknown> = {}) {
    return admin
      .from('submissions')
      .insert({
        public_token: token(),
        delete_token: token(),
        quiz_id: 'diagnostic',
        quiz_version: 1,
        answers: {
          location: 'France',
          edu: 'zz_test_edu',
          field: 'life_sci',
          satisfaction: 'ok',
          goals: ['academia', 'industry'],
          cats: ['bench'],
          values: [],
          workstyle: 'solo',
          risk: 'low',
        },
        profile_type: 'deep_scientist',
        result_snapshot: { v: 1 },
        lang: 'en',
        ...overrides,
      })
      .select('id')
      .single();
  }

  afterAll(async () => {
    if (created.length) await admin.from('submissions').delete().in('id', created);
  });

  describe('anon key', () => {
    for (const table of TABLES) {
      it(`is denied reading ${table}`, async () => {
        // the table must exist (service role can query it) for the anon check to mean anything
        const svc = await admin.from(table).select('*').limit(1);
        expect(svc.error).toBeNull();
        const { data, error } = await anon.from(table).select('*').limit(1);
        // grants are revoked, so this must be a permission error, not merely 0 rows via RLS
        expect(error?.code).toBe('42501');
        expect(data).toBeNull();
      });
    }

    it('cannot update or delete a submission', async () => {
      const sub = await insertSubmission({ free_text: 'original' });
      expect(sub.error).toBeNull();
      const id = sub.data!.id;
      created.push(id);

      const upd = await anon.from('submissions').update({ free_text: 'tampered' }).eq('id', id);
      expect(upd.error).not.toBeNull();
      const del = await anon.from('submissions').delete().eq('id', id);
      expect(del.error).not.toBeNull();

      const row = await admin.from('submissions').select('free_text').eq('id', id).single();
      expect(row.error).toBeNull();
      expect(row.data!.free_text).toBe('original');
    });

    it('cannot insert a submission', async () => {
      const { error } = await anon.from('submissions').insert({
        public_token: token(),
        delete_token: token(),
        quiz_id: 'diagnostic',
        quiz_version: 1,
        answers: {},
        result_snapshot: {},
        lang: 'en',
      });
      expect(error).not.toBeNull();
    });

    it('cannot call stats_counts', async () => {
      const { data, error } = await anon.rpc('stats_counts', { dim: 'edu' });
      expect(error).not.toBeNull();
      expect(data).toBeNull();
    });
  });

  describe('explicit service_role grants (0003)', () => {
    it('service_role has DML on every table, the ai_usage sequence and stats_counts; anon/authenticated have none', () => {
      const tables = TABLES.map((t) => `'public.${t}'`).join(',');
      const out = psql(`
        select
          bool_and(has_table_privilege('service_role', t, 'select,insert,update,delete')
               and has_table_privilege('service_role', t, 'select')
               and has_table_privilege('service_role', t, 'insert')
               and has_table_privilege('service_role', t, 'update')
               and has_table_privilege('service_role', t, 'delete')),
          bool_or(has_table_privilege('anon', t, 'select,insert,update,delete')
               or has_table_privilege('authenticated', t, 'select,insert,update,delete'))
        from unnest(array[${tables}]) as t;
        select has_sequence_privilege('service_role', pg_get_serial_sequence('public.ai_usage', 'id'), 'usage,select'),
               has_sequence_privilege('anon', pg_get_serial_sequence('public.ai_usage', 'id'), 'usage,select,update'),
               has_function_privilege('service_role', 'public.stats_counts(text)', 'execute'),
               has_function_privilege('anon', 'public.stats_counts(text)', 'execute'),
               has_function_privilege('authenticated', 'public.stats_counts(text)', 'execute'),
               has_schema_privilege('service_role', 'public', 'usage');
      `);
      const rows = out.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^[tf](\|[tf])+$/.test(l));
      expect(rows).toEqual(['t|f', 't|f|t|f|f|t']);
    });
  });

  describe('default privileges', () => {
    it('a new public function is not executable by anon/authenticated, but is by service_role', () => {
      const out = psql(`
        begin;
        create function public.zz_default_acl_probe() returns int language sql as 'select 1';
        select has_function_privilege('anon', 'public.zz_default_acl_probe()', 'execute'),
               has_function_privilege('authenticated', 'public.zz_default_acl_probe()', 'execute'),
               has_function_privilege('service_role', 'public.zz_default_acl_probe()', 'execute');
        rollback;
      `);
      const row = out.split(/\r?\n/).find((l) => /^[tf]\|[tf]\|[tf]$/.test(l.trim()));
      expect(row?.trim()).toBe('f|f|t');
    });
  });

  describe('service key', () => {
    it('reads anon-hidden rows and counts them via stats_counts', async () => {
      // unique bucket so rows from other tests in this file don't change the count
      const eduBucket = `zz_test_edu_${token()}`;
      const { data, error } = await insertSubmission({
        answers: { edu: eduBucket, goals: ['academia', 'industry'] },
      });
      expect(error).toBeNull();
      created.push(data!.id);

      const edu = await admin.rpc('stats_counts', { dim: 'edu' });
      expect(edu.error).toBeNull();
      expect(edu.data).toContainEqual({ bucket: eduBucket, n: 1 });

      const goals = await admin.rpc('stats_counts', { dim: 'goals' });
      expect(goals.error).toBeNull();
      const buckets = (goals.data as { bucket: string }[]).map((r) => r.bucket);
      expect(buckets).toEqual(expect.arrayContaining(['academia', 'industry']));

      // the row exists but the anon client still sees nothing
      const hidden = await anon.from('submissions').select('id').eq('id', data!.id);
      expect(hidden.data ?? []).toHaveLength(0);
    });

    it('rejects an unknown stats dimension', async () => {
      const { error } = await admin.rpc('stats_counts', { dim: 'free_text' });
      expect(error).not.toBeNull();
    });

    it('rejects free_text over 600 characters and accepts exactly 600', async () => {
      const tooLong = await insertSubmission({ free_text: 'x'.repeat(601) });
      expect(tooLong.error).not.toBeNull();
      const ok = await insertSubmission({ free_text: 'x'.repeat(600) });
      expect(ok.error).toBeNull();
      created.push(ok.data!.id);
    });

    it('rejects a lang outside fr/en', async () => {
      const { error } = await insertSubmission({ lang: 'de' });
      expect(error).not.toBeNull();
    });

    it('cascades submission deletion to email_signups and ai_usage', async () => {
      const sub = await insertSubmission();
      expect(sub.error).toBeNull();
      const id = sub.data!.id;
      created.push(id);

      const email = await admin
        .from('email_signups')
        .insert({
          email: `zz-test-${token().toLowerCase()}@example.com`,
          consent_text: 'test consent',
          consent_at: new Date().toISOString(),
          submission_id: id,
          lang: 'en',
          unsubscribe_token: token(),
        })
        .select('id')
        .single();
      expect(email.error).toBeNull();

      const usage = await admin
        .from('ai_usage')
        .insert({ submission_id: id, model: 'test', input_tokens: 1, output_tokens: 1, ok: true })
        .select('id')
        .single();
      expect(usage.error).toBeNull();

      const del = await admin.from('submissions').delete().eq('id', id);
      expect(del.error).toBeNull();

      const e = await admin.from('email_signups').select('id').eq('id', email.data!.id);
      const u = await admin.from('ai_usage').select('id').eq('id', usage.data!.id);
      expect(e.data).toHaveLength(0);
      expect(u.data).toHaveLength(0);
    });
  });
});
