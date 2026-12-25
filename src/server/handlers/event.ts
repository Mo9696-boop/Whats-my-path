import { forbiddenOrigin, readJson } from '../http';
import { CLIENT_EVENTS, count, type Metric } from '../metrics';
import type { Deps } from './deps';

const NAMES = new Set<string>(CLIENT_EVENTS);
/** Per isolate and per minute, all callers together: enough for normal use, and a flood cannot fill the database. */
const MAX_PER_MINUTE = 300;
let minute = 0;
let seen = 0;

/** POST /api/event { name }: adds one to an anonymous daily counter. Always answers 204, so it reveals nothing. */
export async function event(req: Request, deps: Deps): Promise<Response> {
  const done = new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  if (forbiddenOrigin(req)) return done;
  const now = Math.floor(deps.now().getTime() / 60_000);
  if (now !== minute) [minute, seen] = [now, 0];
  if (++seen > MAX_PER_MINUTE) return done;
  const body = (await readJson(req, 200)) as { name?: unknown } | null;
  if (typeof body?.name === 'string' && NAMES.has(body.name)) await count(deps, req, body.name as Metric);
  return done;
}
