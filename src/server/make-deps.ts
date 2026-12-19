import { readEnv, type Env } from './env';
import { supabaseDb } from './db';
import { makeAiProvider } from './ai/provider';
import type { AiBinding } from './ai/workers-ai';
import type { Deps } from './handlers/deps';

/** Builds Deps from the Pages Functions bindings. Throws (naming only missing variables) if required secrets are absent. */
export function makeDeps(raw: Env | Record<string, unknown>): Deps {
  const env = readEnv(raw as Record<string, unknown>);
  return { db: supabaseDb(env), ai: makeAiProvider(env, aiBinding(raw)), env, now: () => new Date() };
}

/** The Workers AI binding (wrangler.toml [ai] binding = "AI"), if present. */
function aiBinding(raw: unknown): AiBinding | undefined {
  const b = (raw as { AI?: { run?: unknown } } | null)?.AI;
  return b && typeof b.run === 'function' ? (b as AiBinding) : undefined;
}
