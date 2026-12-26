import type { Career, Lang } from '../../engine/types';
import { t } from '../../engine/i18n';
import { specialtiesByField } from '../../engine/access';
import countries from '../../../content/countries.json';
// Sector labels are static and only translated, so they ship with the code like countries: the 15 current
// sectors, then the 8 sectors of the first catalogue, kept for unpublished careers and saved results.
import sectorsSeed from '../../../content/seed/sectors.json';
import { error, guarded, json, parseLang } from '../http';
import { loadContentCached } from '../memo';
import type { Deps } from './deps';

export type Params = Record<string, string | string[] | undefined>;

const CACHE_SECONDS = 3600;
const ID_SHAPE = /^[A-Za-z0-9_-]{1,64}$/;

/** Merged careers: the old id stays resolvable (it is unpublished in the catalogue). */
export const CAREER_ALIASES: Record<string, string> = {
  'chief-scientific-officer-cso': 'r-d-department-director',
  'clinical-trial-scientist': 'clinical-development-manager',
  'epidemiologist': 'pharmacoepidemiology-rwe-lead',
  'grant-writer-research-development-officer': 'innovation-funding-consultant',
  'innovation-cluster-project-manager': 'innovation-manager',
  'medical-advisor': 'medical-affairs-director',
  'research-director': 'r-d-department-director',
  'research-manager': 'r-d-department-director',
  'science-writer': 'medical-writer',
};

function paramId(params: Params, key: string): string | null {
  const v = params[key];
  return typeof v === 'string' && ID_SHAPE.test(v) ? v : null;
}

const careerView = (c: Career, lang: Lang) => ({
  id: c.id,
  sector: c.sector,
  categories: c.categories,
  goals: c.goals,
  fields: c.fields ?? ['any'],
  min_stage: c.min_stage,
  max_stage: c.max_stage ?? 4,
  title: t(c.title, lang),
  description: t(c.description, lang),
});

const notFound = (what: string) => error('not_found', `${what} not found`, 404);

export function content(req: Request, deps: Deps, params: Params): Promise<Response> {
  return guarded('content.quiz', () => contentInner(req, deps, params));
}

async function contentInner(req: Request, deps: Deps, params: Params): Promise<Response> {
  const quizId = paramId(params, 'quiz');
  if (!quizId) return notFound('quiz');
  const c = await loadContentCached(deps, quizId);
  if (!c) return notFound('quiz');
  const lang = parseLang(new URL(req.url));

  const options: Record<string, { id: string; label: string; desc?: string }[]> = {};
  for (const [set, opts] of Object.entries(c.options)) {
    options[set] = opts.map((o) => ({
      id: o.id,
      label: t(o.label, lang),
      ...(o.desc ? { desc: t(o.desc, lang) } : {}),
    }));
  }

  return json(
    {
      quiz: {
        id: c.quiz.id,
        version: c.quiz.version,
        title: t(c.quiz.title, lang),
        questions: c.quiz.questions.map(({ prompt, sub, title, ...q }) => ({
          ...q,
          prompt: t(prompt, lang),
          ...(sub ? { sub: t(sub, lang) } : {}),
          ...(title ? { title: t(title, lang) } : {}),
        })),
      },
      options,
      specialties: specialtiesByField(c.careers, (c.options.field ?? []).map((o) => o.id)),
      categories: c.categories.map((k) => ({
        id: k.id,
        label: t(k.label, lang),
        sub: t(k.sub, lang),
        icon_svg: k.icon_svg,
        colors: k.colors,
      })),
      profileTypes: c.profileTypes.map((p) => ({
        id: p.id,
        name: t(p.name, lang),
        tagline: t(p.tagline, lang),
        description: t(p.description, lang),
        color: p.color,
      })),
      // db implementations already return published careers only; filter again so this endpoint never leaks drafts
      careers: c.careers.filter((j) => j.published).map((j) => careerView(j, lang)),
      countries,
      sectors: (sectorsSeed as { id: string; label: { en: string; fr?: string } }[]).map((x) => ({
        id: x.id,
        label: t(x.label, lang),
      })),
    },
    200,
    CACHE_SECONDS,
  );
}

export function careersList(req: Request, deps: Deps, params: Params): Promise<Response> {
  return guarded('content.careers', () => careersListInner(req, deps, params));
}

async function careersListInner(req: Request, deps: Deps, _params: Params): Promise<Response> {
  const lang = parseLang(new URL(req.url));
  // the public list is quiz-independent; the only quiz is the diagnostic
  const c = await loadContentCached(deps, 'diagnostic');
  if (!c) return error('unavailable', 'content unavailable', 503);
  const list = c.careers
    .filter((j) => j.published)
    .map((j) => ({ id: j.id, title: t(j.title, lang), sector: j.sector, description: t(j.description, lang) }));
  return json(list, 200, CACHE_SECONDS);
}

export function careerById(req: Request, deps: Deps, params: Params): Promise<Response> {
  return guarded('content.career', () => careerByIdInner(req, deps, params));
}

async function careerByIdInner(req: Request, deps: Deps, params: Params): Promise<Response> {
  const id = paramId(params, 'id');
  if (!id) return notFound('career');
  const c = await deps.db.getCareer(CAREER_ALIASES[id] ?? id);
  if (!c || !c.published) return notFound('career');
  return json(careerView(c, parseLang(new URL(req.url))), 200, CACHE_SECONDS);
}
