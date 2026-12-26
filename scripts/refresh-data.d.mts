export interface MappingRow { id: string; rome: string; romeLevel: string; esco: string | null; escoLevel: string; fap: string | null; employers: string[]; training: string }
export function readMapping(text: string): MappingRow[];
export function sheetRows(xml: string, shared: string[]): string[][];
export function unzip(buf: Buffer): Map<string, () => Buffer>;
