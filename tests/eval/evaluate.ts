import { readFileSync } from 'node:fs';
import { buildResult } from '../../src/engine/result';
import type { Answers, Content } from '../../src/engine/types';
import { loadSeedContent } from '../helpers/content';

export interface Case {
  id: string;
  title: string;
  answers: Record<string, unknown>;
  suitable: string[];
  never: string[];
  notReady: Record<string, string>;
  readyOk: string[];
  longer: string[];
}

export interface CaseResult {
  id: string;
  title: string;
  top5: string[];
  failures: string[];
}

/** Status shown for a career; engines before readiness existed only had a level. */
type Shown = { id: string; level?: string; fit?: { status: string } };

const access = JSON.parse(readFileSync(new URL('../../content/seed/career-access.json', import.meta.url), 'utf8')) as Record<string, { entry: string }>;

export function evaluate(cases: Case[], content: Content = loadSeedContent()) {
  const n = {
    'first career suitable': 0,
    'at least 2 of the first 3 suitable': 0,
    'suitable careers in the first 5 (share)': 0,
    'absurd careers in the first 5 (count)': 0,
    'cases with an absurd career in the first 3': 0,
    'not-ready careers shown as ready (or « très bon choix »)': 0,
    'not-ready careers shown at all': 0,
    'longer-term careers shown as ready': 0,
    'accepted « ready » careers shown, of which ready or to prepare / asks one more answer': '',
    'confirmed posts among the first 3, for people without 2 years outside academia': 0,
  };
  let okOpen = 0;
  let okSeen = 0;
  let okFine = 0;
  let suitable = 0;
  const results = cases.map((c): CaseResult => {
    // the cases were written when this question listed several kinds of supervision
    const lead = Array.isArray(c.answers.lead) ? (c.answers.lead.includes('team') ? 'team' : 'none') : c.answers.lead;
    const a = { ...c.answers, lead } as unknown as Answers;
    const shown = buildResult(a, content, 'fr').snapshot.careers as Shown[];
    const top5 = shown.slice(0, 5).map((x) => x.id);
    const f: string[] = [];
    const s3 = top5.slice(0, 3).filter((x) => c.suitable.includes(x)).length;
    if (c.suitable.includes(top5[0])) n['first career suitable']++;
    else f.push(`first career not on the adviser's list: ${top5[0]}`);
    if (s3 >= 2) n['at least 2 of the first 3 suitable']++;
    else f.push(`only ${s3} of the first 3 suitable`);
    suitable += top5.filter((x) => c.suitable.includes(x)).length;
    const never = top5.filter((x) => c.never.includes(x));
    n['absurd careers in the first 5 (count)'] += never.length;
    if (never.some((x) => top5.indexOf(x) < 3)) n['cases with an absurd career in the first 3']++;
    if (never.length) f.push(`absurd: ${never.join(', ')}`);
    const ready = (x: Shown) => (x.fit ? x.fit.status === 'ready' : x.level === 'top');
    for (const x of shown) {
      if (x.id in c.notReady) {
        n['not-ready careers shown at all']++;
        if (ready(x)) {
          n['not-ready careers shown as ready (or « très bon choix »)']++;
          f.push(`shown as ready: ${x.id} (${c.notReady[x.id]})`);
        }
      }
      if (c.longer.includes(x.id) && ready(x)) n['longer-term careers shown as ready']++;
      if (c.readyOk.includes(x.id)) {
        okSeen++;
        if (!x.fit || x.fit.status === 'ready' || x.fit.status === 'prepare') okFine++;
        else if (x.fit.status === 'unknown') okOpen++;
        else f.push(`too strict: ${x.id} ${x.fit.status}`);
      }
    }
    if (!['y2_5', 'gt5'].includes(String(c.answers.exp))) {
      n['confirmed posts among the first 3, for people without 2 years outside academia'] += top5.slice(0, 3).filter((x) => access[x]?.entry === 'senior').length;
    }
    return { id: c.id, title: c.title, top5, failures: f };
  });
  n['suitable careers in the first 5 (share)'] = Math.round((100 * suitable) / (5 * cases.length)) / 100;
  n['accepted « ready » careers shown, of which ready or to prepare / asks one more answer'] = `${okSeen}: ${okFine} / ${okOpen}`;
  return { totals: n, cases: results };
}
