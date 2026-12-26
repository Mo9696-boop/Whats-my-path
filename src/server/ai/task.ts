import type { z } from 'zod';

/** Plain JSON Schema (the subset every provider accepts): objects are closed and all their keys required. */
export type JsonSchema =
  | { type: 'string'; enum?: readonly string[] }
  | { type: 'boolean' }
  | { type: 'number' }
  | { type: 'array'; items: JsonSchema }
  | { type: 'object'; properties: Record<string, JsonSchema>; required: readonly string[]; additionalProperties: false };

/** One structured-output request. `parse` validates the answer; a refusal there lets a chain try its next model. */
export interface AiTask<T> {
  name: string; // short identifier, used in fixed error messages
  system: string;
  user: string;
  schema: JsonSchema;
  parse: z.ZodType<T>;
  temperature: number;
  maxTokens: number;
  effort?: 'low' | 'medium'; // for reasoning models; 'low' when absent
}

export interface AiTaskResult<T> {
  value: T;
  inputTokens: number;
  outputTokens: number;
  model?: string; // the model that actually answered
}

/** A provider that can run any structured task (the application tools). */
export interface TaskRunner {
  model: string;
  run<T>(task: AiTask<T>): Promise<AiTaskResult<T>>;
}

export function chainRunners(primary: TaskRunner, backup: TaskRunner, onFailure: (e: unknown) => void): TaskRunner {
  return {
    model: primary.model,
    async run(task) {
      try {
        return await primary.run(task);
      } catch (e) {
        onFailure(e);
        return backup.run(task);
      }
    },
  };
}

export const obj = (properties: Record<string, JsonSchema>): JsonSchema => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
export const str: JsonSchema = { type: 'string' };
export const list = (items: JsonSchema): JsonSchema => ({ type: 'array', items });
