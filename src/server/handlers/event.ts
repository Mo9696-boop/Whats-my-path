import { forbiddenOrigin, readJson } from '../http';
import { CLIENT_EVENTS, count, type Metric } from '../metrics';
import type { Deps } from './deps';

const NAMES = new Set<string>(CLIENT_EVENTS);
/** Per isolate and per minute, all callers together: enough for normal use, and a flood cannot fill the database. */
const MAX_PER_MINUTE = 300;
let minute = 0;
let seen = 0;

/** Answers given together are sent together: { name: [..] }, at most this many. */
const MAX_NAMES = 8;

/** POST /api/event { name }: adds one to an anonymous daily counter. Always answers 204, so it reveals nothing. */
export async function event(req: Request, deps: Deps): Promise<Response> {
  const done = new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  if (forbiddenOrigin(req)) return done;
  const now = Math.floor(deps.now().getTime() / 60_000);
  if (now !== minute) [minute, seen] = [now, 0];
  if (++seen > MAX_PER_MINUTE) return done;
  const body = (await readJson(req, 400)) as { name?: unknown } | null;
  const names = Array.isArray(body?.name) ? body.name : [body?.name];
  if (names.length > MAX_NAMES) return done;
  const known = [...new Set(names)].filter((n): n is Metric => typeof n === 'string' && NAMES.has(n));
  await Promise.all(known.map((n) => count(deps, req, n)));
  return done;
}
