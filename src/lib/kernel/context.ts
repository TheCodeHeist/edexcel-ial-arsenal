/* Builds the data-kernel payload for "Ask Kernel" buttons on past-paper pages (runs at build time). */
import type { Crop, Paper, Part, Question } from '../papers/types';
import type { KContext } from './store.svelte';
import { cropUrl } from '../papers/crops';
import { paperSlug, seriesName } from '../papers/registry';

const uniq = (a: string[]) => [...new Set(a)];

/* Whether the question and its mark scheme are too tall to send to Claude, ChatGPT or Gemini as one picture
   (handoff.ts). Those apps shrink a big picture to a pixel budget (about 1.15 megapixels for Claude, 2048 px on
   the long side for ChatGPT) before reading it. Past about 2,800 px of crops at the picture's 1,044 px width,
   the paper's text would end up too small to read, so these go as a PDF instead. That is most Biology Unit 5
   article questions and about a third of whole questions elsewhere; single parts rarely. */
const LONG_PX = 2800;
function isLong(crops: Crop[]): boolean {
  const seen = new Map(crops.map((c) => [c.src, c]));
  return [...seen.values()].reduce((a, c) => a + c.h * (1044 / c.w) + 12, 0) > LONG_PX;
}

/** A whole question: stem, each part's lead-in and text; then every part's mark scheme and the examiners' notes. */
export function questionContext(p: Paper, q: Question, subjectId: string, unitTitle?: string): string {
  const mcq = q.parts.filter((x) => x.kind === 'mcq' && x.answer).map((x) => `${x.label}: ${x.answer}`).join(', ');
  const qp = [...(q.article ?? []), ...q.stem, ...q.parts.flatMap((x) => [...(x.intro ?? []), ...x.qp])];
  const ms = [...q.parts.flatMap((x) => x.ms), ...(q.msNotes ?? [])];
  const ctx: KContext = {
    id: `${p.id}_q${q.number}`,
    title: `${p.unit} ${seriesName(p, true)} · Q${q.number}`,
    subtitle: unitTitle,
    href: `/papers/${subjectId}/${paperSlug(p)}/#q${q.number}`,
    marks: q.marks,
    // Biology Unit 5: the scientific article comes first, as a student reads it (its paragraphs are referred to)
    qp: uniq(qp.map(cropUrl)),
    ms: uniq(ms.map(cropUrl)),
    ...(mcq ? { answer: mcq } : {}),
    ...(p.source.ms ? {} : { noMs: true }),
    ...(isLong([...qp, ...ms]) ? { long: true } : {}),
  };
  return JSON.stringify(ctx);
}

/** One part, as on a topic page: what it needs to be read (stem, lead-in), the part, and its mark scheme. */
export function partContext(p: Paper, q: Question, part: Part, subjectId: string, unitTitle?: string): string {
  return JSON.stringify(partKContext(p, q, part, subjectId, unitTitle));
}

export function partKContext(p: Paper, q: Question, part: Part, subjectId: string, unitTitle?: string): KContext {
  const qp = [...(q.article ?? []), ...q.stem, ...(part.intro ?? []), ...part.qp];
  const ms = [...part.ms, ...(q.msNotes ?? [])];
  return {
    id: `${p.id}_${part.label}`,
    title: `${p.unit} ${seriesName(p, true)} · ${part.label}`,
    subtitle: unitTitle,
    href: `/papers/${subjectId}/${paperSlug(p)}/#q${q.number}`,
    marks: part.marks,
    qp: uniq(qp.map(cropUrl)),
    ms: uniq(ms.map(cropUrl)),
    ...(part.kind === 'mcq' && part.answer ? { answer: `${part.label}: ${part.answer}` } : {}),
    ...(p.source.ms ? {} : { noMs: true }),
    ...(isLong([...qp, ...ms]) ? { long: true } : {}),
  };
}
