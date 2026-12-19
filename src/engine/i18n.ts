import type { I18n, Lang } from './types';

export function t(text: I18n, lang: Lang): string {
  return (lang === 'fr' ? text.fr : undefined) ?? text.en;
}
