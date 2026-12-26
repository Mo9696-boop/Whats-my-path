import type { MappingRow } from './refresh-data.mjs';
export interface References {
  mapping: MappingRow[];
  naf: Record<string, { fr: string; en: string; codes: string[] }>;
  rome: { sheets: Record<string, unknown> };
  esco: { occupations: Record<string, unknown> };
  bmo: { families: Record<string, unknown>; departments: Record<string, { name: string; region: string }> };
}
export function references(): References;
export function careerRef(m: MappingRow, r: References, asks: string[]): { esco: unknown };
export function offerWords(r: References): Record<string, string>;
export function sentences(s: string): string;
export function explorerPage(r: References): string;
export function publicationsPage(): string;
