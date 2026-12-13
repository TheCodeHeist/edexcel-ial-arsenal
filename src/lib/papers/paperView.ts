/* Small helpers shared by the paper pages (live and redesigned) and their question list. */
import type { Paper, Question } from './types';
import { seenElsewhere } from './insightsData';

/** The kinds of answer a question's parts ask for (mcq, short, long…), each once: the type filter's data. */
export const kindsOf = (q: Question) => [...new Set(q.parts.map((x) => x.kind))];

/** How many questions of a paper have each kind, for the type filter's counts. */
export function kindCounts(questions: Question[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const q of questions) for (const k of kindsOf(q)) out[k] = (out[k] ?? 0) + 1;
  return out;
}

/** The questions to star as "asked before": the whole question set again elsewhere, or one of its parts asked again
    (the same rule as the badges on the question cards in PaperQuestions.astro). */
export function askedBefore(p: Paper): Set<number> {
  const { questions, parts } = seenElsewhere(p);
  return new Set(p.questions.filter((q) => (questions.get(q.number)?.same ?? 0) > 1 || q.parts.some((x) => parts.get(x.label)))
    .map((q) => q.number));
}
