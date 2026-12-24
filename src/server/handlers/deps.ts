import type { Db } from '../db';
import type { Env } from '../env';
import type { AiProvider } from '../ai/provider';
import type { TaskRunner } from '../ai/task';
import type { CareerSheet } from '../career-sheet';

export interface Deps {
  db: Db;
  ai: AiProvider | null;
  env: Env;
  now: () => Date;
  tools?: TaskRunner | null; // AI of the application tools
  careerSheet?: (id: string) => Promise<CareerSheet | null>; // public career data, null when unknown
}
