import type { Lang } from '../../engine/types';

// Small words that exist in one language only. Left out on purpose: those both share (on, or, a, an, plus, as, son, me).
const WORDS: Record<Lang, Set<string>> = {
  fr: new Set('le la les de des du une et est sont dans pour que qui avec vous votre vos sur aux ce cette ces par pas ou où nous'.split(' ')),
  en: new Set('the and of to with your you for that is are how would what from this these have has by in it which when'.split(' ')),
};

function score(s: string, lang: Lang): number {
  const words = s.toLowerCase().split(/[^\p{L}]+/u).filter((w) => WORDS[lang].has(w)).length;
  return lang === 'fr' ? words + (s.match(/(?<!\p{L})(?:[ldnj]|qu)['’]\p{L}/giu) ?? []).length : words;
}

/**
 * False when a text, or a good part of it, is written in the other language. Quotes and [placeholders] are ignored, and a
 * borrowed term (« proof of concept ») is not enough. Too few words to tell counts as true.
 */
export function isIn(lang: Lang, s: string): boolean {
  const own = s.replace(/«[^»]*»|“[^”]*”|"[^"]*"|\[[^\]]*\]/g, ' ');
  const other = score(own, lang === 'fr' ? 'en' : 'fr');
  return other < 2 || other * 2 <= score(own, lang);
}
