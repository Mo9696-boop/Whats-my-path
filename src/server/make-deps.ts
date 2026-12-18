import { readEnv, type Env } from './env';
import { supabaseDb } from './db';
import type { Deps } from './handlers/deps';

/** Builds Deps from the Pages Functions bindings. Throws (naming only missing variables) if required secrets are absent. */
export function makeDeps(raw: Env | Record<string, unknown>): Deps {
  const env = readEnv(raw as Record<string, unknown>);
  return { db: supabaseDb(env), ai: null /* wired in Task 15 */, env, now: () => new Date() };
}
