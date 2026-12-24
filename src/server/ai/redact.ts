/** Removes direct contact details before the text leaves for the AI. */
export function redact(s: string): string {
  return s
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[e-mail]')
    .replace(/(?:https?:\/\/|www\.)\S+/gi, '[lien]')
    .replace(/\b(?:[a-z]{2,3}\.)?linkedin\.com\/\S+/gi, '[lien]')
    .replace(/(?<![\d+])(?:\+\d{1,3}[ .-]?(?:\(0\)[ .-]?)?\d|0[1-9])(?:[ .-]?\d{2}){3,5}(?!\d)/g, '[téléphone]');
}
