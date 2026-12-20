export interface ToolsData {
  skills: { map: unknown; fr: unknown; en: unknown };
  dictionary: { map: unknown; fr: unknown; en: unknown };
}
export function toolsData(): ToolsData;
export function dictionaryPage(data: ToolsData): string;
