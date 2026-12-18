import type { Lang } from '../engine/types';

export function json(data: unknown, status = 200, cacheSeconds = 0): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cacheSeconds > 0 ? `public, max-age=${cacheSeconds}` : 'no-store',
    },
  });
}

export function error(code: string, message: string, status: number): Response {
  return json({ error: { code, message } }, status);
}

/** Parses a JSON body; null if over maxBytes (measured, not trusting Content-Length) or invalid. */
export async function readJson(req: Request, maxBytes = 16_384): Promise<unknown | null> {
  if (!req.body) return null;
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    buf.set(c, off);
    off += c.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(buf));
  } catch {
    return null;
  }
}

/** lang query param; anything other than 'en' (including absent) is French, the platform default. */
export function parseLang(url: URL): Lang {
  return url.searchParams.get('lang') === 'en' ? 'en' : 'fr';
}
