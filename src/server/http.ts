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

/**
 * Cross-site write guard for state-changing POSTs: a present Origin that differs from the request URL's
 * origin is refused. An absent Origin (curl, server-to-server, tests) is allowed; browsers always send one on POST.
 */
export function forbiddenOrigin(req: Request): Response | null {
  const origin = req.headers.get('origin');
  if (origin === null || origin === new URL(req.url).origin) return null;
  return error('forbidden_origin', 'cross-origin request refused', 403);
}

/** JSON-body POSTs must say so: a text/plain or form body is a CORS "simple" request that skips preflight. */
export function unsupportedMediaType(req: Request): Response | null {
  const type = (req.headers.get('content-type') ?? '').trim().toLowerCase();
  if (type.startsWith('application/json')) return null;
  return error('unsupported_media_type', 'content-type must be application/json', 415);
}

/**
 * Logs a handler failure with a fixed label and only the error's code (DbError) or class name.
 * Never the message, stack or any input value: those can contain user data.
 */
export function logFailure(label: string, e: unknown): void {
  let kind: string = typeof e;
  if (e instanceof Error) {
    const code = (e as { code?: unknown }).code;
    // a code is a short identifier (Postgres SQLSTATE / PostgREST); anything else is not logged
    kind = e.name === 'DbError' && typeof code === 'string' && /^[A-Za-z0-9_]{1,16}$/.test(code) ? `DbError ${code}` : e.name;
  }
  console.error(`[${label}] failed:`, kind);
}

/** Runs a handler; any thrown error is logged (label + code/name only) and becomes a generic JSON 500. */
export async function guarded(label: string, run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (e) {
    logFailure(label, e);
    return error('internal', 'Something went wrong', 500);
  }
}
