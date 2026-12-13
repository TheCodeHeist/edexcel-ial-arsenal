/* Small helpers shared by the paper pages (live and redesigned) and their question list. */
import type { Question } from './types';

/** The kinds of answer a question's parts ask for (mcq, short, long…), each once: the type filter's data. */
export const kindsOf = (q: Question) => [...new Set(q.parts.map((x) => x.kind))];

/** How many questions of a paper have each kind, for the type filter's counts. */
export function kindCounts(questions: Question[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const q of questions) for (const k of kindsOf(q)) out[k] = (out[k] ?? 0) + 1;
  return out;
}
