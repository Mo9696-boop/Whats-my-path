import type { AnalysisSections, Content, Lang } from '../../engine/types';
import { t } from '../../engine/i18n';
import { activeGoals } from '../../engine/goals';
import { DbError, FK_VIOLATION, type SubmissionRow } from '../db';
import { error, forbiddenOrigin, guarded, json } from '../http';
import { isTokenShaped } from '../tokens';
import { rateLimit } from '../ratelimit';
import { loadContentCached } from '../memo';
import { TOP_CAREERS } from '../ai/prompt';
import type { AiInput } from '../ai/provider';
import type { Deps } from './deps';
import type { Params } from './content';

const AI_LIMIT_PER_HOUR = 3;

const notFound = () => error('not_found', 'result not found', 404);
const reply = (analysis_source: 'template' | 'ai', analysis: AnalysisSections) => json({ analysis_source, analysis });

function regionName(code: string, lang: Lang): string {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Stored answers as human labels in the submission's language, so the model sees words, not ids. */
export function answersLabels(row: SubmissionRow, content: Content | null): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  const questions = content?.quiz.questions ?? [];
  for (const [key, value] of Object.entries(row.answers)) {
    const q = questions.find((x) => x.id === key);
    // 'cats' lives in content.categories, every other set in content.options (as in engine/validate.ts)
    const opts: { id: string; label: Content['categories'][number]['label'] }[] = !q?.optionsRef
      ? []
      : q.optionsRef === 'cats'
        ? (content?.categories ?? [])
        : (content?.options[q.optionsRef] ?? []);
    const label = (id: string) => {
      if (key === 'location') return regionName(id, row.lang);
      const o = opts.find((x) => x.id === id);
      return o ? t(o.label, row.lang) : id;
    };
    // goals retired in phase 3 (academia, phd, postdoc) may remain in stored answers: never send them
    const kept = Array.isArray(value) && key === 'goals' ? activeGoals(value) : value;
    out[key] = Array.isArray(kept) ? kept.map(label) : label(kept);
  }
  return out;
}

/** A deleted submission (FK violation) has nothing to log; any other db error propagates. */
async function logUsage(deps: Deps, u: Parameters<Deps['db']['logAiUsage']>[0]): Promise<void> {
  try {
    await deps.db.logAiUsage(u);
  } catch (e) {
    if (e instanceof DbError && e.code === FK_VIOLATION) return;
    throw e;
  }
}

export function generateAnalysis(req: Request, deps: Deps, params: Params): Promise<Response> {
  // any non-provider failure (a DbError) becomes a generic JSON 500; provider failures never reach the guard
  return guarded('analysis.generate', () => generateAnalysisInner(req, deps, params));
}

async function generateAnalysisInner(req: Request, deps: Deps, params: Params): Promise<Response> {
  const refused = forbiddenOrigin(req);
  if (refused) return refused;
  const token = typeof params.token === 'string' && isTokenShaped(params.token) ? params.token : null;
  if (!token) return notFound();
  const row = await deps.db.getSubmissionByPublicToken(token);
  if (!row) return notFound();
  if (row.analysis) return reply(row.analysis_source, row.analysis);

  const template = () => reply('template', row.result_snapshot.analysis);
  const ai = deps.ai;
  if (!row.free_text || !ai) return template();
  if (!(await rateLimit(deps, req, 'ai', AI_LIMIT_PER_HOUR))) return template();

  const input: AiInput = {
    lang: row.lang,
    profile: row.result_snapshot.profile,
    topCareers: row.result_snapshot.careers.slice(0, TOP_CAREERS),
    answersLabels: answersLabels(row, await loadContentCached(deps, row.quiz_id)),
    freeText: row.free_text,
  };

  // one generation per submission: a concurrent or repeated click loses the claim and gets the template
  if (!(await deps.db.claimAiGeneration(row.id, deps.now()))) return template();

  let result: Awaited<ReturnType<typeof ai.generate>>;
  try {
    result = await ai.generate(input);
  } catch (e) {
    // provider messages are fixed strings ('gemini: http 429', 'gemini: timeout', ...): never the key or response text
    console.error('[analysis.ai] failed:', e instanceof Error && /^\w+: [\w .-]{1,60}$/.test(e.message) ? e.message : 'error');
    await logUsage(deps, { submission_id: row.id, model: ai.model, input_tokens: 0, output_tokens: 0, ok: false });
    return template();
  }

  await deps.db.saveAiAnalysis(row.id, result.sections);
  // the analysis is saved: usage logging is best-effort and must not turn this into a 500
  try {
    await logUsage(deps, {
      submission_id: row.id,
      model: result.model ?? ai.model,
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
      ok: true,
    });
  } catch {
    /* ignored */
  }
  return reply('ai', result.sections);
}
