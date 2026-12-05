/* The question bank: every checked question of a subject, across all its units, in a compact shape the browser
   can filter and sort (see query.ts). Built at build time from the registry as /papers/<subject>/bank.json; the
   parts' extracted text, needed only for a text search, is a separate file (bank-text.json) fetched on demand,
   and the crops come from each unit's mock-paper pool (/papers/<subject>/mock/<unit>.json) only for the
   questions being shown or exported. */
import type { PartKind, TagStatus } from './types';

export interface BankTopic {
  id: string;
  short: string;
  text: string;
  unit: string;          // the unit whose spec lists it
  group: string;         // its spec heading's id, e.g. '4.4'
  core?: number;         // a core practical's number
  skill?: true;          // a practical-skills tag
}

export interface BankGroup { id: string; title: string; unit: string }

export interface BankPaper {
  id: string;            // 'WPH14_2023_06_A'
  unit: string;
  series: string;        // '2023-06'
  variant?: string;      // 'A'
  source: string;        // 'WPH14 Jun 2023 (A)'
}

export interface BankPart {
  l: string;             // label, '13(b)(ii)'
  m: number;             // marks
  k: PartKind;
  t: number[];           // topics, as indexes into Bank.topics
  a?: string;            // MCQ answer
  s: TagStatus;
}

export interface BankQuestion {
  p: number;             // index into Bank.papers
  n: number;             // number on the paper
  m: number;             // marks
  c: 'human' | 'machine';
  parts: BankPart[];
  note?: 1;              // the question has a note for students
}

export interface BankUnit { code: string; badge: string; title: string; level?: 'AS' | 'A2' }

export interface Bank {
  subject: string;
  units: BankUnit[];
  topics: BankTopic[];   // in spec order
  groups: BankGroup[];
  papers: BankPaper[];
  questions: BankQuestion[];
}

/** bank-text.json: each question's parts' extracted text, aligned with Bank.questions. */
export type BankText = string[][];

/** IAS or IA2. Science units 1–3 are AS, 4–6 A2. Maths: P1, P2, FP1, M1, S1, D1 are AS units, the rest A2. */
export function levelOf(code: string): 'AS' | 'A2' | undefined {
  const sci = /^W(PH|CH|BI)1(\d)$/.exec(code);
  if (sci) return Number(sci[2]) <= 3 ? 'AS' : 'A2';
  if (['WMA11', 'WMA12', 'WFM01', 'WME01', 'WST01', 'WDM11', 'WDM01', 'WMA01'].includes(code)) return 'AS';
  if (/^W(MA|FM|ME|ST)\d\d$/.test(code)) return 'A2';
  return undefined;
}
