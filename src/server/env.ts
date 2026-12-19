// Server-side environment. These values are secrets: never serialize Env into a response.
export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  AI_API_KEY: string;
  AI_PROVIDER: string;
  AI_MODEL: string;
  AI_ENABLED: string;
  RATE_LIMIT_SALT: string;
  DEV: string; // 'true' only in local development (.dev.vars); enables the fake AI provider
}

const REQUIRED = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RATE_LIMIT_SALT'] as const;
const OPTIONAL = ['AI_API_KEY', 'AI_PROVIDER', 'AI_MODEL', 'AI_ENABLED', 'DEV'] as const;

/** Reads Env from a bindings/process.env-like object. Throws naming (only) the missing variables. */
export function readEnv(source: Record<string, unknown>): Env {
  const missing = REQUIRED.filter((k) => typeof source[k] !== 'string' || source[k] === '');
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  const env = {} as Env;
  for (const k of REQUIRED) env[k] = source[k] as string;
  for (const k of OPTIONAL) env[k] = typeof source[k] === 'string' ? (source[k] as string) : '';
  return env;
}
