import { z } from 'zod';

// Live job offers. Adzuna allows a free public site to show its listings if every ad is labelled "Adzuna" with a link
// and closed ads disappear (https://developer.adzuna.com/docs/terms_of_service): nothing is stored, only short caching.

export interface JobOffer {
  title: string;
  company: string;
  place: string;
  created: string; // YYYY-MM-DD
  url: string;
}

const responseSchema = z.object({
  results: z.array(
    z.object({
      title: z.string(),
      created: z.string(),
      redirect_url: z.string(),
      company: z.object({ display_name: z.string().optional() }).optional(),
      location: z.object({ display_name: z.string().optional() }).optional(),
    }),
  ),
});

/** Academic posts, internships and apprenticeships: not what the site is for. */
const EXCLUDED =
  /post-?\s?doc|doctorant|\bphd (?:student|position|candidate)|\bth[eè]se\b|ma[iî]tre de conf|enseignant|professeur|\blecturer\b|\bstage\b|stagiaire|\bintern(?:ship)?\b|alternan|apprenti/i;
const plain = (s: string) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

function adzunaUrl(u: string): string | null {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && /(^|\.)adzuna\.(fr|com|co\.uk)$/.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

export async function searchOffers(id: string, key: string, what: string, max = 6, timeoutMs = 8000): Promise<JobOffer[]> {
  const q = new URLSearchParams({ app_id: id, app_key: key, what, results_per_page: '20', max_days_old: '45', 'content-type': 'application/json' });
  let body: unknown;
  try {
    const res = await fetch(`https://api.adzuna.com/v1/api/jobs/fr/search/1?${q}`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`adzuna: http ${res.status}`);
    body = await res.json();
  } catch (e) {
    // never rethrow a fetch error as is: its message can hold the URL, and so the key
    throw new Error(e instanceof Error && /^adzuna: http \d+$/.test(e.message) ? e.message : 'adzuna: request failed');
  }
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success) throw new Error('adzuna: unexpected response shape');
  const out: JobOffer[] = [];
  const seen = new Set<string>();
  for (const r of parsed.data.results) {
    const title = plain(r.title);
    const company = plain(r.company?.display_name ?? '');
    const url = adzunaUrl(r.redirect_url);
    const dup = `${title}|${company}`.toLowerCase();
    if (!url || !title || EXCLUDED.test(title) || /universit/i.test(company) || seen.has(dup)) continue;
    seen.add(dup);
    out.push({ title, company, place: plain(r.location?.display_name ?? ''), created: r.created.slice(0, 10), url });
    if (out.length === max) break;
  }
  return out;
}
