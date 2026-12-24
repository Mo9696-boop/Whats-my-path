/**
 * Research fields the quiz offers since quiz version 3 that used to be one broad option. Texts and tools
 * written for the broad field still apply through parentField; saved answers may still hold 'social'.
 */
const PARENT: Record<string, string> = { eng: 'physics', econ: 'social', psy: 'social', socio: 'social', law: 'social', hum: 'social' };

export const parentField = (field: string): string => (Object.hasOwn(PARENT, field) ? PARENT[field] : field);
export const childFields = (field: string): string[] => Object.keys(PARENT).filter((f) => PARENT[f] === field);

/** 2: usual background (or a career that names none), 1: credible one, 0: foreign. « Interdisciplinary » is never foreign. */
export function fieldRating(field: string, fields: Record<string, number>): 0 | 1 | 2 {
  // a broad field saved before the split counts as the best of its parts, and the other way round
  const w = Math.max(...[field, parentField(field), ...childFields(field), 'any'].map((f) => fields[f] ?? 0));
  if (w >= 2) return 2;
  if (w > 0) return Object.values(fields).includes(2) ? 1 : 2;
  return field === 'other' ? 1 : 0;
}
