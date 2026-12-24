import type { Lang } from '../engine/types';

/** public/metiers/data/<id>.json, written by scripts/build-career-pages.mjs from the career pages' own content. */
export interface CareerSheetText {
  title: string;
  summary: string;
  week: string[];
  skills: { text: string; phd: boolean }[];
  routes: string[];
  salary: string[];
  salaryNote: string;
  employers: string[];
  edge: string[];
  pitfalls: string[];
  notForYou: string[];
  missions: string[];
  profile: string[];
}
export type CareerSheet = { id: string; slug: string; search: string } & Record<Lang, CareerSheetText>;

export const isCareerId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{1,79}$/.test(v);

/** Reads a career sheet from the site's own static files. */
export function sheetLoader(assets?: { fetch(url: string): Promise<Response> }) {
  return async (id: string): Promise<CareerSheet | null> => {
    if (!assets || !isCareerId(id)) return null;
    const res = await assets.fetch(`https://assets.local/metiers/data/${id}.json`);
    // an unknown path can be answered with the HTML 404 page
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
    return (await res.json()) as CareerSheet;
  };
}
