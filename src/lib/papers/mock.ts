/* Mock papers: whole past-paper questions, picked to a mark total, a topic list and Pearson's mix.

   The site ships each unit's checked questions as a small JSON pool (/papers/<subject>/mock/<unit>.json, built
   from the registry); the page picks from it in the browser. Picking is seeded, so a mock is its link: the
   same options and seed give the same questions (as long as the registry hasn't changed). */
import type { Paper, PartKind, Question } from './types';
import { ownCrops } from './crops';

/** A crop as the mock needs it: data-repo path and pixel size. */
export interface MockCrop { src: string; w: number; h: number }

export interface MockPart {
  label: string;
  marks: number;
  kind: PartKind;
  topics: string[];
  answer?: string;          // MCQ key
  intro?: MockCrop[];
  qp: MockCrop[];
  ms: MockCrop[];
}

export interface MockQuestion {
  paper: string;            // 'WPH14_2023_06'
  slug: string;             // its paper page, 'wph14_2023_06'
  source: string;           // 'WPH14 Jun 2023'
  number: number;
  /** the original label when the item is one part of a question ('13(b)(ii)'), for the question bank */
  label?: string;
  marks: number;
  stem: MockCrop[];
  parts: MockPart[];
  note?: string;            // a note for students (registry/<subject>/notes.json)
  msNotes?: MockCrop[];     // Maths: the mark scheme's notes for examiners
  article?: MockCrop[];     // Biology Unit 5: the pre-released scientific article this question is about
  /** its paper's mark scheme isn't out yet: in the pool for the question bank's pictures, never picked for a mock */
  noMs?: true;
}

export interface MockPool {
  unit: string;
  /** Pearson's minutes per mark for this unit (e.g. 90 min / 80 marks), for the timer. */
  minutesPerMark: number;
  /** a full paper's marks and the share of them that are multiple choice, for a paper-like mix */
  paperMarks: number;
  mcqShare: number;
  questions: MockQuestion[];
}

export interface MockOptions {
  unit: string;
  marks: number;
  topics: string[];         // empty: any topic
  mcq: boolean;             // include multiple-choice questions (links made before `kinds` existed say mcq=0)
  /** question types: only questions with at least one part of one of these kinds. Empty: any type. */
  kinds?: PartKind[];
  seed: string;
}

/** The question types a mock can be limited to, in the order the page lists them. */
export const KINDS: { kind: PartKind; label: string }[] = [
  { kind: 'mcq', label: 'Multiple choice' },
  { kind: 'short', label: 'Short answer' },
  { kind: 'calc', label: 'Calculation' },
  { kind: 'draw', label: 'Diagram / graph' },
  { kind: 'extended', label: 'Extended (*)' },
];

/** Does the question have a part of one of these kinds? */
export function hasKind(q: { parts: { kind: PartKind }[] }, kinds: PartKind[]): boolean {
  return q.parts.some((p) => kinds.includes(p.kind));
}

const crop = (c: { src: string; w: number; h: number }): MockCrop => ({ src: c.src, w: c.w, h: c.h });

export function isMcq(q: { parts: { kind: PartKind }[] }): boolean {
  return q.parts.every((p) => p.kind === 'mcq');
}

/** One question of the registry in the pool's shape. */
export function toMockQuestion(p: Paper, q: Question, source: string, note?: string): MockQuestion {
  return {
    paper: p.id, slug: p.id.toLowerCase(), source, number: q.number, marks: q.marks,
    stem: q.stem.map(crop),
    parts: q.parts.map((x) => ({
      label: x.label, marks: x.marks, kind: x.kind, topics: x.topics,
      ...(x.kind === 'mcq' && x.answer ? { answer: x.answer } : {}),
      ...(x.intro?.length ? { intro: x.intro.map(crop) } : {}),
      qp: ownCrops(x).map(crop), ms: x.ms.map(crop),
    })),
    ...(note ? { note } : {}),
    ...(q.msNotes?.length ? { msNotes: q.msNotes.map(crop) } : {}),
    ...(q.article?.length ? { article: q.article.map(crop) } : {}),
  };
}

/* ---- seeded randomness ---- */

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** mulberry32: small, fast, good enough to shuffle questions. */
export function rng(seed: string): () => number {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newSeed(): string {
  return Math.random().toString(36).slice(2, 8);
}

function shuffle<T>(xs: T[], r: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---- picking ---- */

const key = (q: MockQuestion) => `${q.paper}#${q.number}`;

/** Fill `target` marks from `cands` (already shuffled), preferring questions that bring topics not yet covered
    and spreading them over papers (at most `perPaper` from one paper). */
function fill(cands: MockQuestion[], target: number, r: () => number, chosen: MockQuestion[], wanted?: Set<string>) {
  const used = new Set(chosen.map(key));
  const covered = new Set(chosen.flatMap((q) => q.parts.flatMap((p) => p.topics)));
  const fromPaper = new Map<string, number>();
  for (const q of chosen) fromPaper.set(q.paper, (fromPaper.get(q.paper) ?? 0) + 1);
  const picked: MockQuestion[] = [];
  let left = target;
  const perPaper = 2;
  while (left > 0) {
    let best: MockQuestion | undefined, bestScore = -1, seen = 0;
    for (const q of cands) {
      if (used.has(key(q)) || q.marks > left || (fromPaper.get(q.paper) ?? 0) >= perPaper) continue;
      const topics = q.parts.flatMap((p) => p.topics);
      const fresh = new Set(topics.filter((t) => !covered.has(t) && (!wanted || wanted.has(t)))).size;
      const score = fresh + r() * 0.8;
      if (score > bestScore) { best = q; bestScore = score; }
      if (++seen >= 12) break;          // look a little ahead in the shuffle, not through the whole pool
    }
    if (!best) break;
    picked.push(best);
    used.add(key(best));
    fromPaper.set(best.paper, (fromPaper.get(best.paper) ?? 0) + 1);
    for (const p of best.parts) for (const t of p.topics) covered.add(t);
    left -= best.marks;
  }
  // Short of the target: swap one picked question for an unused one exactly `left` marks bigger.
  if (left > 0) {
    outer: for (let i = picked.length - 1; i >= 0; i--) {
      for (const c of cands) {
        if (!used.has(key(c)) && c.marks === picked[i].marks + left) {
          used.delete(key(picked[i]));
          picked[i] = c;
          used.add(key(c));
          left = 0;
          break outer;
        }
      }
    }
  }
  return picked;
}

/* Some units set the same questions in the same places on every paper. WPH16 (Physics Unit 6) always has four:
   1 a short practical question, 2 planning an experiment, 3 a table of results to plot as a graph, 4 uncertainties
   and a calculation. A mock that picked freely could hold no graph question or two of them, so for these units it
   takes each question from the same place on some past paper: its Q3 is always some paper's Q3. Only for the
   paper-like mix: once a student limits topics or types, they get what they asked for. */
interface Layout { places: number[]; keep: number }
const LAYOUTS: Record<string, Layout> = {
  WPH16: { places: [1, 2, 3, 4], keep: 3 },
};

/** The series a paper belongs to: a paper and its alternative (WPH16_2025_10_A) count as one. */
const series = (q: MockQuestion) => q.paper.replace(/_A$/, '');

/** One question from each place, in the paper's order, adding up to exactly `target` marks, each from a different
    series. A full paper's length uses every place, as the real paper does; a shorter mock uses some of them, always
    keeping `keep` (WPH16's graph question). Undefined when no set adds up, and pick() then fills the marks as for any other unit. */
function pickByLayout(cands: MockQuestion[], { places, keep: kept }: Layout, target: number, full: boolean, r: () => number): MockQuestion[] | undefined {
  const at = places.map((n) => shuffle(cands.filter((q) => q.number === n), r));
  if (at.some((xs) => !xs.length)) return;
  const keep = places.indexOf(kept);
  // Every set of places holding `keep`, with how many ways its questions add up to `target`. A set is drawn at
  // random, weighted by those ways, so a short mock isn't stuck with the one set (and so the few questions) that
  // happens to use the most places.
  const ways = (set: number[]) => {
    let w = new Map([[0, 1]]);
    for (const i of set) {
      const next = new Map<number, number>();
      for (const [sum, n] of w) for (const q of at[i]) {
        if (sum + q.marks <= target) next.set(sum + q.marks, (next.get(sum + q.marks) ?? 0) + n);
      }
      w = next;
    }
    return w.get(target) ?? 0;
  };
  const sets: { set: number[]; n: number }[] = [];
  for (let m = 0; m < 1 << places.length; m++) {
    const set = places.map((_, i) => i).filter((i) => m & (1 << i));
    if (m & (1 << keep) && (!full || set.length === places.length)) sets.push({ set, n: ways(set) });
  }
  let open = sets.filter((s) => s.n > 0);
  while (open.length) {
    let x = r() * open.reduce((t, s) => t + s.n, 0);
    const { set } = open.find((s) => (x -= s.n) < 0) ?? open[open.length - 1];
    open = open.filter((s) => s.set !== set);
    const got: MockQuestion[] = [];
    const used = new Set<string>();
    let tries = 0;
    const walk = (i: number, left: number): boolean => {
      if (i === set.length) return left === 0;
      if (++tries > 20000) return false;
      for (const q of at[set[i]]) {
        if (q.marks > left || used.has(series(q))) continue;
        got.push(q); used.add(series(q));
        if (walk(i + 1, left - q.marks)) return true;
        got.pop(); used.delete(series(q));
      }
      return false;
    };
    if (walk(0, target)) return got;
  }
}

/** The mock's questions: multiple choice first (as on Pearson's papers), then the rest from fewest marks up; for a unit
    with a fixed layout (LAYOUTS), the paper's own order. */
export function pick(pool: MockPool, o: MockOptions): MockQuestion[] {
  const kinds = o.kinds ?? [];
  const r = rng(`${o.seed}|${o.unit}|${o.marks}|${o.topics.join(',')}|${o.mcq ? 1 : 0}${kinds.length ? `|${kinds.join(',')}` : ''}`);
  const wanted = o.topics.length ? new Set(o.topics) : undefined;
  let cands = pool.questions.filter((q) => !q.noMs);
  if (wanted) cands = cands.filter((q) => q.parts.some((p) => p.topics.some((t) => wanted.has(t))));
  if (!o.mcq) cands = cands.filter((q) => !isMcq(q));
  if (!kinds.length && !wanted && LAYOUTS[o.unit]) {
    const got = pickByLayout(cands, LAYOUTS[o.unit], o.marks, o.marks >= pool.paperMarks, r);
    if (got) return got;
  }
  if (kinds.length) {
    // Only the chosen types: no paper-like mix to keep, just fill the marks (multiple choice still first).
    const got = fill(shuffle(cands.filter((q) => hasKind(q, kinds)), r), o.marks, r, [], wanted);
    return [...got.filter(isMcq), ...got.filter((q) => !isMcq(q)).sort((x, y) => x.marks - y.marks)];
  }
  const mcqs = shuffle(cands.filter(isMcq), r);
  const rest = shuffle(cands.filter((q) => !isMcq(q)), r);
  // A paper-like share of multiple choice (10 of 80 marks); with a topic filter, whatever fits.
  const mcqTarget = !o.mcq || !mcqs.length ? 0
    : wanted ? Math.min(Math.round(o.marks * 0.25), mcqs.reduce((n, q) => n + q.marks, 0))
    : Math.round(o.marks * pool.mcqShare);
  const a = fill(mcqs, mcqTarget, r, [], wanted);
  const got = a.reduce((n, q) => n + q.marks, 0);
  const b = fill(rest, o.marks - got, r, a, wanted);
  const short = o.marks - got - b.reduce((n, q) => n + q.marks, 0);
  const c = short > 0 ? fill(mcqs.filter((q) => !a.includes(q)), short, r, [...a, ...b], wanted) : [];
  return [...[...a, ...c], ...b.sort((x, y) => x.marks - y.marks)];
}

/* ---- the link ---- */

export function toQuery(o: MockOptions): string {
  const q = new URLSearchParams({ unit: o.unit, marks: String(o.marks), seed: o.seed });
  if (o.topics.length) q.set('topics', o.topics.join(','));
  if (!o.mcq) q.set('mcq', '0');
  if (o.kinds?.length) q.set('types', o.kinds.join(','));
  return q.toString();
}

export function fromQuery(s: string): Partial<MockOptions> {
  const q = new URLSearchParams(s);
  const out: Partial<MockOptions> = {};
  if (q.get('unit')) out.unit = q.get('unit')!;
  const m = Number(q.get('marks'));
  if (m > 0 && m <= 200) out.marks = Math.round(m);
  if (q.get('seed')) out.seed = q.get('seed')!.slice(0, 16);
  if (q.get('topics')) out.topics = q.get('topics')!.split(',').filter(Boolean).slice(0, 100);
  if (q.get('mcq') === '0') out.mcq = false;
  const known = new Set(KINDS.map((k) => k.kind));
  if (q.get('types')) out.kinds = q.get('types')!.split(',').filter((k): k is PartKind => known.has(k as PartKind));
  return out;
}
