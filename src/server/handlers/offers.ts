import words from '../../../content/referentiels/offers.json';
import { error, guarded, json } from '../http';
import { TtlMemo } from '../memo';
import { rateLimit } from '../ratelimit';
import type { Deps } from './deps';

// Job offers of France Travail. Their API is open to approved organisations only: without FT_CLIENT_ID and
// FT_CLIENT_SECRET this answers { available: false } and the page shows prefilled searches instead (docs/integrations.md).
const TOKEN_URL = 'https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire';
const SEARCH_URL = 'https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search';
const SCOPE = 'api_offresdemploiv2 o2dsoffre';
const HOURLY = 60;
const CACHE_SECONDS = 900;
const TIMEOUT_MS = 8000;
const MAX_TEXT = 6000; // what /offre accepts

export interface Offer {
  id: string;
  title: string;
  employer: string | null;
  place: string | null;
  date: string | null;
  contract: string | null;
  experience: string | null;
  salary: string | null;
  text: string | null;
  url: string;
}
interface Found {
  available: true;
  fetched: string;
  total: number;
  offers: Offer[];
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
type Raw = Record<string, unknown>;
const part = (o: Raw, k: string): Raw => (o[k] && typeof o[k] === 'object' ? (o[k] as Raw) : {});

/** One offer as France Travail gives it. What is missing stays null; without an identifier or a title it is dropped. */
export function toOffer(o: Raw): Offer | null {
  const id = text(o.id);
  const title = text(o.intitule);
  if (!id || !/^[A-Za-z0-9]{1,20}$/.test(id) || !title) return null;
  const date = text(o.dateCreation);
  return {
    id,
    title,
    employer: text(part(o, 'entreprise').nom),
    place: text(part(o, 'lieuTravail').libelle),
    date: date && /^\d{4}-\d\d-\d\d/.test(date) ? date.slice(0, 10) : null,
    contract: text(o.typeContratLibelle) ?? text(o.typeContrat),
    experience: text(o.experienceLibelle),
    salary: text(part(o, 'salaire').libelle),
    text: text(o.description)?.slice(0, MAX_TEXT) ?? null,
    url: `https://candidat.francetravail.fr/offres/recherche/detail/${id}`,
  };
}

const memo = new TtlMemo<Found>(CACHE_SECONDS * 1000);
let token: { value: string; expires: number } | null = null;
/** Test hook. */
export function resetOffers(): void {
  memo.clear();
  token = null;
}

async function call(url: string, init: RequestInit): Promise<Response> {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!r.ok) throw new Error('france travail');
  return r;
}
async function accessToken(deps: Deps): Promise<string> {
  const now = deps.now().getTime();
  if (token && token.expires > now) return token.value;
  const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: deps.env.FT_CLIENT_ID!, client_secret: deps.env.FT_CLIENT_SECRET!, scope: SCOPE });
  const d = (await (await call(TOKEN_URL, { method: 'POST', body })).json()) as { access_token?: unknown; expires_in?: unknown };
  if (typeof d.access_token !== 'string') throw new Error('france travail');
  token = { value: d.access_token, expires: now + Math.max(0, (Number(d.expires_in) || 0) - 60) * 1000 };
  return token.value;
}

/** GET /api/offers?career=&dep=&exp=1|2|3&contract=CDI|CDD|MIS */
export function offers(req: Request, deps: Deps): Promise<Response> {
  return guarded('offers', async () => {
    const q = new URL(req.url).searchParams;
    const [career, dep, exp, contract] = ['career', 'dep', 'exp', 'contract'].map((k) => q.get(k) ?? '');
    if (!Object.hasOwn(words, career) || !/^(\d{2,3}|2[AB])?$/.test(dep) || !/^[123]?$/.test(exp) || !/^(CDI|CDD|MIS)?$/.test(contract)) return error('invalid', 'invalid search', 400);
    if (!deps.env.FT_CLIENT_ID || !deps.env.FT_CLIENT_SECRET) return json({ available: false });
    if (!(await rateLimit(deps, req, 'offers', HOURLY))) return error('rate_limited', 'too many requests', 429);
    const found = await memo.get([career, dep, exp, contract].join('|'), deps.now(), async () => {
      const search = new URLSearchParams({ motsCles: (words as Record<string, string>)[career], sort: '1', range: '0-19', ...(dep && { departement: dep }), ...(exp && { experience: exp }), ...(contract && { typeContrat: contract }) });
      const r = await call(`${SEARCH_URL}?${search}`, { headers: { authorization: `Bearer ${await accessToken(deps)}`, accept: 'application/json' } });
      const raw = r.status === 204 ? [] : ((await r.json()) as { resultats?: Raw[] }).resultats ?? [];
      const list = raw.map(toOffer).filter((o): o is Offer => o !== null);
      const total = Number(/\/(\d+)$/.exec(r.headers.get('content-range') ?? '')?.[1] ?? list.length);
      return { available: true as const, fetched: deps.now().toISOString(), total, offers: list };
    });
    return json(found);
  });
}
