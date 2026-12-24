import { readEnv, type Env } from './env';
import { supabaseDb } from './db';
import { makeAiProvider, makeToolsRunner } from './ai/provider';
import { sheetLoader } from './career-sheet';
import type { AiBinding } from './ai/workers-ai';
import type { Deps } from './handlers/deps';

/** Builds Deps from the Pages Functions bindings. Throws (naming only missing variables) if required secrets are absent. */
export function makeDeps(raw: Env | Record<string, unknown>): Deps {
  const env = readEnv(raw as Record<string, unknown>);
  const binding = aiBinding(raw);
  return {
    db: supabaseDb(env),
    ai: makeAiProvider(env, binding),
    env,
    now: () => new Date(),
    tools: makeToolsRunner(env, binding),
    careerSheet: sheetLoader((raw as { ASSETS?: { fetch(url: string): Promise<Response> } }).ASSETS),
  };
}

/** The Workers AI binding (wrangler.toml [ai] binding = "AI"), if present. */
function aiBinding(raw: unknown): AiBinding | undefined {
  const b = (raw as { AI?: { run?: unknown } } | null)?.AI;
  return b && typeof b.run === 'function' ? (b as AiBinding) : undefined;
}
