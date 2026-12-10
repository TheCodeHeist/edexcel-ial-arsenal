/* Build-time only (it reads the whole registry): a unit's mock-paper pool. The browser gets it as JSON. */
import { papersForUnit, isPublished, seriesName, questionNote, hasMarkScheme } from './registry';
import { isMcq, toMockQuestion, type MockPool } from './mock';
import type { Question, Subject } from './types';

/** The commonest value: a unit's paper length and timing, ignoring the odd paper with none recorded. */
function mode(xs: number[]): number {
  const n = new Map<number, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

export function pool(subject: Subject, unit: string, withNoMs = false): MockPool {
  // a mock is marked by the student afterwards: papers whose mark scheme isn't out yet stay out of it until it is.
  // `withNoMs` (the unit's JSON, which the question bank also draws its pictures from) keeps their questions,
  // flagged `noMs` so pick() passes them over; the mock's timing and mix still come from marked papers only.
  const all = papersForUnit(subject, unit);
  const papers = all.filter(hasMarkScheme);
  // a question about a scientific article this copy of the paper lacks can't be answered: it stays on its paper's
  // page, which says so, but out of mocks and the question bank
  const answerable = (q: Question) => !(q.article && q.article.length === 0);
  const questions = (withNoMs ? all : papers).flatMap((p) => p.questions.filter((q) => isPublished(q) && answerable(q)).map((q) => ({
    ...toMockQuestion(p, q, `${p.unit} ${seriesName(p, true)}`, questionNote(p, q)),
    ...(hasMarkScheme(p) ? {} : { noMs: true as const }) })));
  const marked = questions.filter((q) => !q.noMs);
  const marks = mode(papers.map((p) => p.totalMarks));
  const minutes = mode(papers.filter((p) => p.durationMin).map((p) => p.durationMin));
  const total = marked.reduce((n, q) => n + q.marks, 0);
  const mcq = marked.filter(isMcq).reduce((n, q) => n + q.marks, 0);
  return { unit, minutesPerMark: marks ? minutes / marks : 1.2, paperMarks: marks, mcqShare: total ? mcq / total : 0, questions };
}

