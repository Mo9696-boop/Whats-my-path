import { z } from 'zod';
import type { Answers, Content } from './types';
import { DEFAULT_TIMELINE } from './timeline';

function allowedIds(content: Content, ref: string): string[] {
  const list = ref === 'cats' ? content.categories : content.options[ref];
  return (list ?? []).map((o) => o.id);
}

export function validateAnswers(
  input: unknown,
  content: Content,
  countries: string[],
): { ok: true; answers: Answers } | { ok: false; issues: string[] } {
  const countrySet = new Set(countries.map((c) => c.toUpperCase()));
  const shape: Record<string, z.ZodType> = {};

  for (const q of content.quiz.questions) {
    if (q.type === 'country') {
      shape[q.id] = z
        .string()
        .transform((s) => s.trim().toUpperCase())
        .refine((s) => countrySet.has(s), 'unknown country');
      continue;
    }
    const ids = allowedIds(content, q.optionsRef ?? q.id);
    const one = z.string().refine((s) => ids.includes(s), 'unknown option');
    let many = z
      .array(one)
      .min(1, 'at least one required')
      .refine((a) => new Set(a).size === a.length, 'duplicate values');
    if (q.max !== undefined) many = many.refine((a) => a.length <= q.max!, `at most ${q.max} choices`);
    const schema = q.type === 'single' ? one : many;
    shape[q.id] = q.required === false ? schema.optional() : schema;
  }

  const result = z.object(shape).strict().safeParse(input);
  if (result.success) {
    const answers = result.data as unknown as Answers;
    // A question added after launch: a missing answer gets its default, so every new submission has it.
    if (content.quiz.questions.some((q) => q.id === 'timeline') && answers.timeline === undefined) {
      answers.timeline = DEFAULT_TIMELINE;
    }
    return { ok: true, answers };
  }
  return {
    ok: false,
    issues: result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
  };
}
