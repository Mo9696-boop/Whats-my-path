export interface LegacyAnswerSet {
  edu: string;
  field: string;
  satisfaction: string;
  goals: string[];
  cats: string[];
  values: string[];
  workstyle: string;
  risk: string;
}

export interface Legacy {
  run(stateLiteral: string, expr: string): unknown;
}

export function legacySource(): string;
export function loadLegacy(): Legacy;
export function stateLiteral(set: LegacyAnswerSet): string;
export function visibleText(html: string): string;
