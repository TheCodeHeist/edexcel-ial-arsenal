/* Insights (issue #3): patterns in a unit's past papers, for the browser. The build turns each unit's registry
   into one compact file (/papers/<subject>/insights/<unit>.json, made by insightsData.ts), fetched only when a
   student picks that unit; the statistics here are worked out from it in the browser.

   Everything is a description of what has been set, never a forecast: Pearson doesn't promise to follow a
   pattern, and the page says so. */
import type { PartKind } from './types';

export interface InsightPaper {
  id: string;
  slug: string;          // paper page, /papers/<subject>/<slug>/
  series: string;        // '2023-06'
  label: string;         // 'Jun 2023 (A)'
  tick: string;          // column head in the heatmap, under its year: 'Jun', 'Jun A'
  marks: number;         // marks of its checked questions
  total: number;         // the paper's marks
}

export interface InsightTopic {
  id: string;
  short: string;
  text: string;
  group: number;         // index into UnitInsights.groups; -1 for a point from another unit's spec
  marks: number[];       // marks on parts tagged with it, per paper (a part with two tags counts for both)
}

export interface InsightQ {
  p: number;             // index into papers
  n: number;             // question number
  m: number;             // marks
  g?: number;            // in a 'similar' cluster: which group of questions that read the same it belongs to
}

/** Questions that read the same (a reused question, perhaps with a word or a number changed), or alike. */
export interface InsightCluster {
  level: 'same' | 'similar';
  qs: InsightQ[];        // oldest first
  snippet: string;       // the oldest one's opening words
}

/** Parts that ask the same thing in other words, found by reading each spec point's parts side by side
    (pipeline/repeat_audit.py → registry/<subject>/repeats/<unit>.json). */
export interface InsightAsked {
  label: string;         // what is asked: 'Conditions to bring about and maintain fusion in a star'
  parts: { p: number; n: number; l: string; m: number }[];   // paper index, question number, part label, marks; oldest first
  checked?: 'human' | 'machine';   // a person confirmed it, or a second AI reader did; otherwise the first reader's judgement
}

export interface UnitInsights {
  subject: string;
  unit: string;
  title: string;
  papers: InsightPaper[];               // oldest first; only papers with checked questions
  groups: { id: string; title: string; marks: number[] }[];   // spec headings; marks split evenly between a part's tags
  topics: InsightTopic[];               // the unit's spec points in spec order, then points from other units
  kinds: Record<PartKind, number>[];    // marks by question type, per paper
  clusters: InsightCluster[];
  asked: InsightAsked[];                // most asked first; empty until the unit's repeat audit has started
  audited: boolean;                     // the repeat audit has covered every spec point of the unit
}

/* ---- repeats: word-pair TF-IDF vectors compared by cosine similarity ---- */

/** At or above: the same question set again (verbatim or nearly). Tuned by reading pairs from every subject. */
export const SAME = 0.85;
/** At or above (and below SAME): a question built the same way, often with different numbers or wording. */
export const SIMILAR = 0.72;

type Vec = Map<string, number>;

/* Instructions printed on many questions, which say nothing about the question itself. */
const BOILERPLATE = [
  /in this question you must show (all stages of your|detailed reasoning|your) working\.?/gi,
  /(answers|solutions) (relying|based) (entirely )?on calculator technology (are|is) not acceptable\.?/gi,
  /you (should|must) (refer to|use) the data booklet\.?|refer to the data booklet\.?/gi,
  /\(total for question \d+ = \d+ marks?\)/gi,
];

/** A question's text without its number and the instructions it shares with other questions. */
export function clean(text: string): string {
  let t = text.replace(/^\s*\*?\s*\d+\s*\.?\s+/, '');
  for (const r of BOILERPLATE) t = t.replace(r, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

function pairs(text: string): string[] {
  const w = clean(text).toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?/g) ?? [];
  const out: string[] = [];
  for (let i = 1; i < w.length; i++) out.push(`${w[i - 1]} ${w[i]}`);
  return out;
}

/** One vector per text (null when too short to compare), weighted by how rare each word pair is among them. */
export function vectors(texts: string[]): (Vec | null)[] {
  const counts = texts.map((t) => {
    const c = new Map<string, number>();
    for (const x of pairs(t)) c.set(x, (c.get(x) ?? 0) + 1);
    return c;
  });
  const df = new Map<string, number>();
  for (const c of counts) for (const k of c.keys()) df.set(k, (df.get(k) ?? 0) + 1);
  const n = texts.length;
  return counts.map((c) => {
    if (c.size < 12) return null;   // too little text to tell one question from another
    const v: Vec = new Map();
    let norm = 0;
    for (const [k, x] of c) { const w = x * Math.log(n / df.get(k)!); v.set(k, w); norm += w * w; }
    norm = Math.sqrt(norm);
    if (!norm) return null;
    for (const [k, w] of v) v.set(k, w / norm);
    return v;
  });
}

export function cosine(a: Vec, b: Vec): number {
  if (a.size > b.size) [a, b] = [b, a];
  let s = 0;
  for (const [k, w] of a) { const y = b.get(k); if (y) s += w * y; }
  return s;
}

/* ---- statistics on a unit ---- */

export interface TopicStats {
  topic: InsightTopic;
  seen: number;           // series in which it was tested (on either paper of the series)
  share: number;          // seen / series
  perPaper: number;       // average marks per paper
  last: string | null;    // the last series it was tested in, '2025-10'
  since: number;          // series sat since then (all of them if never)
  every: number;          // on average, tested once every this many series
  staple: boolean;        // tested in at least three series out of four
  due: boolean;           // tested often, but not for longer than usual
}

export function seriesOf(u: UnitInsights): string[] {
  return [...new Set(u.papers.map((p) => p.series))];
}

export function topicStats(u: UnitInsights): TopicStats[] {
  const series = seriesOf(u);
  const at = new Map(series.map((s, i) => [s, i]));
  return u.topics.map((topic) => {
    const hit = new Set<number>();
    topic.marks.forEach((m, i) => { if (m > 0) hit.add(at.get(u.papers[i].series)!); });
    const last = hit.size ? Math.max(...hit) : -1;
    const seen = hit.size;
    const since = series.length - 1 - last;
    const share = series.length ? seen / series.length : 0;
    const every = seen ? series.length / seen : Infinity;
    return {
      topic, seen, share,
      perPaper: u.papers.length ? topic.marks.reduce((a, b) => a + b, 0) / u.papers.length : 0,
      last: last >= 0 ? series[last] : null,
      since,
      every,
      staple: series.length >= 4 && share >= 0.75,
      due: seen >= 3 && share >= 0.3 && since >= Math.max(2, Math.ceil(1.5 * every)),
    };
  });
}

const MONTH: Record<string, string> = { '01': 'Jan', '06': 'Jun', '10': 'Oct' };
/** '2025-10' → 'Oct 2025' */
export function seriesLabel(s: string): string {
  const [y, m] = s.split('-');
  return `${MONTH[m] ?? m} ${y}`;
}
