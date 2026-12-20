// Upserts content/seed/* into Supabase. Idempotent: safe to run repeatedly.
// Usage: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npx tsx scripts/seed.ts
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('seed: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const read = (f: string) => JSON.parse(readFileSync(new URL(`../content/seed/${f}`, import.meta.url), 'utf8'));
const now = () => new Date().toISOString();

async function upsert(table: string, rows: Record<string, unknown>[], onConflict: string) {
  const { error } = await sb.from(table).upsert(rows, { onConflict });
  if (error) throw new Error(`seed ${table}: ${error.message}`);
  console.log(`seed: ${table} ${rows.length}`);
}

type Row = Record<string, unknown>;

async function main() {
  // sectors before careers (careers.sector references sectors.id)
  await upsert(
    'sectors',
    read('sectors.json').map((s: Row) => ({ id: s.id, label: s.label, colors: s.colors, updated_at: now() })),
    'id',
  );
  await upsert(
    'categories',
    read('categories.json').map((c: Row, i: number) => ({
      id: c.id,
      label: c.label,
      sub: c.sub,
      icon_svg: c.icon_svg,
      colors: c.colors,
      sort: i,
      updated_at: now(),
    })),
    'id',
  );
  await upsert(
    'profile_types',
    read('profile_types.json').map((p: Row, i: number) => ({
      id: p.id,
      name: p.name,
      tagline: p.tagline,
      description: p.description,
      color: p.color,
      sort: i,
      updated_at: now(),
    })),
    'id',
  );
  await upsert(
    'careers',
    read('careers.json').map((j: Row, i: number) => ({
      id: j.id,
      sector: j.sector,
      categories: j.categories,
      goals: j.goals,
      fields: j.fields ?? ['any'],
      min_stage: j.min_stage,
      max_stage: j.max_stage ?? 4,
      title: j.title,
      description: j.description,
      published: j.published,
      sort: i,
      updated_at: now(),
    })),
    'id',
  );

  const options = read('options.json') as Record<string, Row[]>;
  const optionRows = Object.entries(options).flatMap(([set_id, list]) =>
    list.map((o, i) => ({ set_id, id: o.id, label: o.label, descr: o.desc ?? null, sort: i })),
  );
  await upsert('options', optionRows, 'set_id,id');
  // Options removed from the seed (e.g. the academic goals retired in phase 3) must leave the database too.
  for (const [set_id, list] of Object.entries(options)) {
    const ids = list.map((o) => String(o.id));
    const { error } = await sb.from('options').delete().eq('set_id', set_id).not('id', 'in', `(${ids.join(',')})`);
    if (error) throw new Error(`seed options cleanup ${set_id}: ${error.message}`);
  }

  const quiz = read('quiz-diagnostic.json');
  await upsert('quizzes', [{ id: quiz.id, version: quiz.version, title: quiz.title, definition: quiz.questions }], 'id,version');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
