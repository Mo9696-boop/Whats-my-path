import type { Db } from '../db';
import type { Env } from '../env';
import type { AiProvider } from '../ai/provider';

export interface Deps {
  db: Db;
  ai: AiProvider | null;
  env: Env;
  now: () => Date;
}
