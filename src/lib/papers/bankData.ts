/* Build-time only (it reads the whole registry): a subject's question bank, and its parts' text, for the browser. */
import { PAPER_SUBJECTS } from '../../data/paperSubjects';
import { papersFor, isPublished, seriesName, topicList, questionNote } from './registry';
import { levelOf, type Bank, type BankText } from './bank';
import type { Subject } from './types';

export function bank(subject: Subject): Bank {
  const s = PAPER_SUBJECTS.find((x) => x.id === subject)!;
  const list = topicList(subject);
  const topics: Bank['topics'] = [];
  const groups: Bank['groups'] = [];
  for (const u of list?.units ?? []) for (const g of u.groups) {
    groups.push({ id: g.id, title: g.title, unit: u.code });
    for (const p of g.points) topics.push({ id: p.id, short: p.short, text: p.text, unit: u.code, group: g.id,
      ...(p.core !== undefined ? { core: p.core } : {}), ...(p.skill ? { skill: true as const } : {}) });
  }
  const index = new Map(topics.map((t, i) => [t.id, i]));
  const papers: Bank['papers'] = [];
  const questions: Bank['questions'] = [];
  for (const p of papersFor(subject)) {
    const qs = p.questions.filter(isPublished);
    if (!qs.length) continue;
    const pi = papers.push({ id: p.id, unit: p.unit, series: p.series, ...(p.variant ? { variant: p.variant } : {}),
      source: `${p.unit} ${seriesName(p, true)}${p.source.ms ? '' : ' · no mark scheme yet'}` }) - 1;
    for (const q of qs) questions.push({
      p: pi, n: q.number, m: q.marks, c: q.check as 'human' | 'machine',
      parts: q.parts.map((x) => ({ l: x.label, m: x.marks, k: x.kind,
        t: x.topics.map((t) => index.get(t)).filter((i): i is number => i !== undefined),
        ...(x.kind === 'mcq' && x.answer ? { a: x.answer } : {}), s: x.tagStatus })),
      ...(questionNote(p, q) ? { note: 1 as const } : {}),
    });
  }
  const present = new Set(papers.map((p) => p.unit));
  return {
    subject,
    units: s.units.filter((u) => present.has(u.code)).map((u) => ({ code: u.code, badge: u.badge, title: u.title,
      ...(levelOf(u.code) ? { level: levelOf(u.code) } : {}) })),
    topics, groups, papers, questions,
  };
}

/** Each question's parts' extracted text, in the bank's order; whitespace squeezed. */
export function bankText(subject: Subject): BankText {
  const out: BankText = [];
  for (const p of papersFor(subject)) for (const q of p.questions.filter(isPublished))
    out.push(q.parts.map((x) => (x.text ?? '').replace(/\s+/g, ' ').trim()));
  return out;
}
