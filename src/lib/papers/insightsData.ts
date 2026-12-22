/* Build-time only (it reads the registry): each unit's insights file, and the questions a paper shares with
   others of its unit (shown on the paper page). See insights.ts. */
import { PAPER_SUBJECTS } from '../../data/paperSubjects';
import { papersForUnit, isPublished, seriesName, paperSlug, topicList } from './registry';
import { vectors, cosine, clean, SAME, SIMILAR, type InsightAsked, type InsightCluster, type InsightTopic, type UnitInsights } from './insights';
import type { Crop, Paper, PartKind, Subject } from './types';
import { ownCrops } from './crops';

const KIND_LIST: PartKind[] = ['mcq', 'short', 'calc', 'draw', 'extended'];
const SHORT_MONTHS: Record<string, string> = { '01': 'Jan', '06': 'Jun', '10': 'Oct' };

/** The papers of a unit that have checked questions, oldest first. */
function unitPapers(subject: Subject, unit: string): Paper[] {
  return papersForUnit(subject, unit).filter((p) => p.questions.some(isPublished));
}

/* ---- repeats ---- */

interface Found { clusters: InsightCluster[] }
const foundCache = new Map<string, Found>();

function find(parent: number[], i: number): number {
  while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
  return i;
}

/** Group a unit's checked questions that read alike (never two from the same paper). */
function repeats(subject: Subject, unit: string, papers: Paper[]): Found {
  const key = `${subject}/${unit}`;
  const hit = foundCache.get(key);
  if (hit) return hit;
  const qs: { p: number; n: number; m: number; text: string }[] = [];
  papers.forEach((paper, p) => {
    for (const q of paper.questions.filter(isPublished))
      qs.push({ p, n: q.number, m: q.marks, text: q.parts.map((x) => x.text ?? '').join(' ').replace(/\s+/g, ' ').trim() });
  });
  const vec = vectors(qs.map((q) => q.text));
  const same = qs.map((_, i) => i);
  const alike = qs.map((_, i) => i);
  for (let i = 0; i < qs.length; i++) {
    const a = vec[i];
    if (!a) continue;
    for (let j = i + 1; j < qs.length; j++) {
      const b = vec[j];
      if (!b || qs[i].p === qs[j].p) continue;
      const s = cosine(a, b);
      if (s < SIMILAR) continue;
      alike[find(alike, i)] = find(alike, j);
      if (s >= SAME) same[find(same, i)] = find(same, j);
    }
  }
  const groups = new Map<number, number[]>();
  qs.forEach((_, i) => {
    const r = find(alike, i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(i);
  });
  const clusters: InsightCluster[] = [];
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    // two questions of one paper joined through others: the words they share are generic, not the question
    if (new Set(members.map((i) => qs[i].p)).size < members.length) continue;
    members.sort((a, b) => qs[a].p - qs[b].p || qs[a].n - qs[b].n);
    const roots = [...new Set(members.map((i) => find(same, i)))];
    const level = roots.length === 1 ? 'same' : 'similar';
    clusters.push({
      level,
      qs: members.map((i) => ({ p: qs[i].p, n: qs[i].n, m: qs[i].m, ...(level === 'similar' ? { g: roots.indexOf(find(same, i)) } : {}) })),
      snippet: snip(qs[members[0]].text),
    });
  }
  // the most-set first, then the most recently set
  clusters.sort((a, b) => b.qs.length - a.qs.length || b.qs[b.qs.length - 1].p - a.qs[a.qs.length - 1].p);
  const out = { clusters };
  foundCache.set(key, out);
  return out;
}

function snip(text: string, n = 160): string {
  const t = clean(text).replace(/^\s*\*?\s*(\([a-z]+\)\s*)+/, '').replace(/\s*\(\d+\)\s*$/, '');
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  return `${cut.slice(0, cut.lastIndexOf(' ') > n * 0.6 ? cut.lastIndexOf(' ') : n)}…`;
}

/** A part reused word for word, whatever its tags. */
const VERBATIM = 0.9;

/* ---- parts asked again in other words (the repeat audit) ---- */

interface RepeatFile { unit: string; points: Record<string, { groups: { label: string; parts: string[]; checked?: 'human' | 'machine'; concern?: string }[] }> }
const REPEAT_FILES = import.meta.glob<RepeatFile>('/registry/*/repeats/*.json', { eager: true, import: 'default' });

interface AskedPart { p: number; q: number; label: string; marks: number }
/** Who checked a group: a person ('human'), the AI checker ('machine', or a mix of the two), or nobody yet (null). */
export type RepeatCheck = 'human' | 'machine' | null;
interface AskedGroup { label: string; parts: AskedPart[]; checked: RepeatCheck }
const askedCache = new Map<string, { groups: AskedGroup[]; audited: boolean }>();

/** The audit's groups of a unit, joined where a part was grouped under two spec points; only checked parts. */
function askedGroups(subject: Subject, unit: string, papers: Paper[]): { groups: AskedGroup[]; audited: boolean } {
  const key = `${subject}/${unit}`;
  const hit = askedCache.get(key);
  if (hit) return hit;
  const file = REPEAT_FILES[`/registry/${subject}/repeats/${unit}.json`];
  const where = new Map<string, AskedPart>();
  papers.forEach((paper, p) => {
    for (const q of paper.questions.filter(isPublished)) for (const x of q.parts)
      where.set(`${paper.id} ${x.label}`, { p, q: q.number, label: x.label, marks: x.marks });
  });
  const keys: string[] = [];
  const index = new Map<string, number>();
  const parent: number[] = [];
  const labels: { label: string; size: number }[] = [];
  const id = (k: string) => {
    if (!index.has(k)) { index.set(k, keys.length); keys.push(k); parent.push(parent.length); labels.push({ label: '', size: 0 }); }
    return index.get(k)!;
  };
  // a part reused word for word joins its group even when tagged under another spec point (or starts one)
  const texts: string[] = [];
  const order: string[] = [];
  papers.forEach((paper) => {
    for (const q of paper.questions.filter(isPublished)) for (const x of q.parts) { order.push(`${paper.id} ${x.label}`); texts.push(x.text ?? ''); }
  });
  const vec = vectors(texts);
  const holders = new Map<string, number[]>();
  vec.forEach((v, i) => { if (v) for (const k of v.keys()) { if (!holders.has(k)) holders.set(k, []); holders.get(k)!.push(i); } });
  const rare = Math.max(3, texts.length * 0.02);
  const text: [number, number][] = [];
  vec.forEach((a, i) => {
    if (!a) return;
    const cand = new Set<number>();
    for (const k of a.keys()) { const h = holders.get(k)!; if (h.length <= rare) for (const j of h) if (j > i) cand.add(j); }
    for (const j of cand) {
      if (order[i].split(' ')[0] === order[j].split(' ')[0]) continue;
      if (cosine(a, vec[j]!) >= VERBATIM) text.push([i, j]);
    }
  });
  const named: [number, string, number][] = [];
  const checks: [number, RepeatCheck][] = [];
  for (const point of Object.values(file?.points ?? {})) for (const g of point.groups) {
    // the AI checker wasn't sure of it: off the site until a person decides
    if (g.concern && g.checked !== 'human') continue;
    const ids = g.parts.filter((k) => where.has(k)).map(id);
    if (ids.length < 2) continue;
    for (const i of ids.slice(1)) parent[find(parent, i)] = find(parent, ids[0]);
    named.push([ids[0], g.label, ids.length]);
    checks.push([ids[0], g.checked ?? null]);
  }
  // join by words only where that keeps one part per paper in the group
  const papersIn = new Map<number, Set<number>>();
  const ps = (r: number) => {
    if (!papersIn.has(r)) papersIn.set(r, new Set(keys.map((k, i) => [k, i] as const).filter(([, i]) => find(parent, i) === r).map(([k]) => where.get(k)!.p)));
    return papersIn.get(r)!;
  };
  for (const [i, j] of text) {
    const a = find(parent, id(order[i])), b = find(parent, id(order[j]));
    if (a === b) continue;
    const pa = ps(a), pb = ps(b);
    if ([...pa].some((x) => pb.has(x))) continue;
    parent[b] = a;
    for (const x of pb) pa.add(x);
    papersIn.delete(b);
  }
  const textOf = new Map(order.map((k, i) => [k, texts[i]]));
  const by = new Map<number, number[]>();
  keys.forEach((_, i) => { const r = find(parent, i); if (!by.has(r)) by.set(r, []); by.get(r)!.push(i); });
  // a joined group keeps the label of its biggest original group
  const label = new Map<number, [string, number]>();
  for (const [i, l, n] of named) { const r = find(parent, i); if (!label.has(r) || label.get(r)![1] < n) label.set(r, [l, n]); }
  // as checked as the least-checked audit group joined into it (a word-for-word join needs no check)
  const rank = { human: 2, machine: 1 } as const;
  const checked = new Map<number, RepeatCheck>();
  for (const [i, c] of checks) {
    const r = find(parent, i), was = checked.has(r) ? checked.get(r)! : 'human';
    checked.set(r, !was || !c ? null : rank[c] < rank[was] ? c : was);
  }
  const groups: AskedGroup[] = [...by.entries()].filter(([, xs]) => xs.length > 1)
    // two parts of one paper joined through others: something generic joined them, so trust none of it
    .filter(([, xs]) => new Set(xs.map((i) => where.get(keys[i])!.p)).size === xs.length)
    .map(([r, xs]) => {
      const parts = xs.map((i) => where.get(keys[i])!).sort((a, b) => a.p - b.p || a.q - b.q);
      return { label: label.get(r)?.[0] ?? snip(textOf.get(keys[xs.sort((a, b) => where.get(keys[a])!.p - where.get(keys[b])!.p)[0]]) ?? '', 90), parts,
        checked: checked.get(r) ?? null };
    });
  groups.sort((a, b) => b.parts.length - a.parts.length || b.parts[b.parts.length - 1].p - a.parts[a.parts.length - 1].p);
  // every spec point with parts from two papers or more (as the audit's todo counts them) has been recorded
  const need = new Set<string>();
  const seenIn = new Map<string, Set<number>>();
  papers.forEach((paper, p) => {
    for (const q of paper.questions.filter(isPublished)) for (const x of q.parts) if (x.topics[0]) {
      if (!seenIn.has(x.topics[0])) seenIn.set(x.topics[0], new Set());
      seenIn.get(x.topics[0])!.add(p);
    }
  });
  for (const [t, s] of seenIn) if (s.size > 1) need.add(t);
  const audited = !!file && [...need].every((t) => t in file.points);
  const out = { groups, audited };
  askedCache.set(key, out);
  return out;
}

/* ---- a unit's insights ---- */

export function unitInsights(subject: Subject, unit: string): UnitInsights {
  const s = PAPER_SUBJECTS.find((x) => x.id === subject)!;
  const papers = unitPapers(subject, unit);
  const list = topicList(subject);
  const own = list?.units.find((u) => u.code === unit);

  const groups: UnitInsights['groups'] = (own?.groups ?? []).map((g) => ({ id: g.id, title: g.title, marks: papers.map(() => 0) }));
  const topics: InsightTopic[] = [];
  const byId = new Map<string, InsightTopic>();
  (own?.groups ?? []).forEach((g, gi) => {
    for (const pt of g.points) {
      const t: InsightTopic = { id: pt.id, short: pt.short, text: pt.text, group: gi, marks: papers.map(() => 0) };
      topics.push(t);
      byId.set(pt.id, t);
    }
  });
  // points from other units' specs (practical units, synoptic questions), in spec order after the unit's own
  const foreign: InsightTopic[] = [];
  for (const u of list?.units ?? []) for (const g of u.groups) for (const pt of g.points) {
    if (byId.has(pt.id)) continue;
    const used = papers.some((p) => p.questions.some((q) => isPublished(q) && q.parts.some((x) => x.topics.includes(pt.id))));
    if (!used) continue;
    const t: InsightTopic = { id: pt.id, short: pt.short, text: pt.text, group: -1, marks: papers.map(() => 0) };
    foreign.push(t);
    byId.set(pt.id, t);
  }
  topics.push(...foreign);
  const groupOf = new Map<string, number>(topics.map((t) => [t.id, t.group]));

  const kinds = papers.map(() => Object.fromEntries(KIND_LIST.map((k) => [k, 0])) as Record<PartKind, number>);
  papers.forEach((paper, pi) => {
    for (const q of paper.questions.filter(isPublished)) for (const part of q.parts) {
      kinds[pi][part.kind] += part.marks;
      const tags = part.topics.filter((t) => byId.has(t));
      for (const t of tags) byId.get(t)!.marks[pi] += part.marks;
      const own = tags.filter((t) => groupOf.get(t)! >= 0);
      for (const t of own) groups[groupOf.get(t)!].marks[pi] += part.marks / own.length;
    }
  });
  for (const g of groups) g.marks = g.marks.map((m) => Math.round(m * 10) / 10);

  return {
    subject,
    unit,
    title: s.units.find((u) => u.code === unit)?.title ?? unit,
    papers: papers.map((p) => ({
      id: p.id, slug: paperSlug(p), series: p.series, label: seriesName(p, true),
      tick: `${SHORT_MONTHS[p.series.slice(5)] ?? p.series.slice(5)}${p.variant ? ` ${p.variant}` : ''}`,
      marks: p.questions.filter(isPublished).reduce((n, q) => n + q.marks, 0),
      total: p.totalMarks,
    })),
    groups,
    topics,
    kinds,
    clusters: repeats(subject, unit, papers).clusters,
    ...(() => {
      const a = askedGroups(subject, unit, papers);
      return { audited: a.audited, asked: a.groups.filter((g) => new Set(g.parts.map((x) => papers[x.p].series)).size > 1)
        .map((g): InsightAsked => ({ label: g.label, ...(g.checked ? { checked: g.checked } : {}),
        parts: g.parts.map((x) => ({ p: x.p, n: x.q, l: x.label, m: x.marks })) })) };
    })(),
  };
}

/** The units of a subject with checked questions, for the insights page's picker. */
export function insightUnits(subject: Subject) {
  const s = PAPER_SUBJECTS.find((x) => x.id === subject)!;
  return s.units.map((u) => ({ code: u.code, badge: u.badge, title: u.title, papers: unitPapers(subject, u.code).length }))
    .filter((u) => u.papers > 0);
}

/** For the paper page: by question number, the other papers of its unit with the same or a similar question. */
export interface SeenElsewhere { slug: string; name: string; series: string; n: number; same: boolean; here?: true; peek?: Peek }

/** What a repeat chip's hover card shows of the other paper's question: where it starts, and its marks. Only for
    questions that are published (checked), since the card shows the crop itself. */
export interface Peek { crop: Crop; marks: number }

function peekQuestion(p: Paper, n: number): Peek | undefined {
  const q = p.questions.find((x) => x.number === n);
  const crop = q && isPublished(q) ? q.stem[0] ?? q.parts[0]?.qp[0] : undefined;
  return q && crop ? { crop, marks: q.marks } : undefined;
}
function peekPart(p: Paper, n: number, label: string): Peek | undefined {
  const q = p.questions.find((x) => x.number === n);
  const part = q && isPublished(q) ? q.parts.find((x) => x.label === label) : undefined;
  const crop = part && (ownCrops(part)[0] ?? part.qp[0]);
  return part && crop ? { crop, marks: part.marks } : undefined;
}

/* Counts are of exam series, not papers: a series' main and A papers are sat by different students (and a few A
   papers are near copies of the main one), so a question on both is one sitting, not two. */
const seriesCount = (xs: { series: string }[]) => new Set(xs.map((x) => x.series)).size;

export interface SeenInfo {
  same: number;            // series with this very question, counting this one
  alike: number;           // series with this question or one built the same way, counting this one
  from: string;            // the first and last series it was set in: 'Jan 2021', 'Jun 2026'
  to: string;
  all: SeenElsewhere[];    // every appearance, oldest first, this one marked `here`
}

export interface AskedAgain {
  label: string;           // what is asked
  times: number;           // series that have asked it, counting this one
  checked: RepeatCheck;    // a person confirmed the group (repeat review), or the AI checker did, or nobody yet
  from: string;
  to: string;
  all: (SeenElsewhere & { part: string })[];   // oldest first, this part marked `here`
}

export interface PaperRepeats {
  questions: Map<number, SeenInfo>;      // whole questions set again (matched by their words)
  parts: Map<string, AskedAgain>;        // by part label: parts asked again, in any words (the repeat audit)
}

export function seenElsewhere(p: Paper): PaperRepeats {
  const papers = unitPapers(p.subject, p.unit);
  const me = papers.findIndex((x) => x.id === p.id);
  const out: PaperRepeats = { questions: new Map(), parts: new Map() };
  if (me < 0) return out;
  const year = (x: Paper) => seriesName(x, true).replace(/ \(.*\)$/, '');
  for (const c of repeats(p.subject, p.unit, papers).clusters) {
    for (const q of c.qs.filter((x) => x.p === me)) {
      const all = c.qs.map((x) => ({
        slug: paperSlug(papers[x.p]), name: `${papers[x.p].unit} ${seriesName(papers[x.p], true)}`, series: papers[x.p].series,
        n: x.n, same: c.level === 'same' || x.g === q.g, ...(x.p === me ? { here: true as const } : { peek: peekQuestion(papers[x.p], x.n) }),
      }));
      out.questions.set(q.n, { same: seriesCount(all.filter((x) => x.same)), alike: seriesCount(all),
        from: year(papers[c.qs[0].p]), to: year(papers[c.qs[c.qs.length - 1].p]), all });
    }
  }
  for (const g of askedGroups(p.subject, p.unit, papers).groups) {
    const mine = g.parts.find((x) => x.p === me);
    if (!mine) continue;
    // already said by the question's own note: the whole question was set again in those same papers
    const whole = out.questions.get(mine.q);
    const covered = whole && g.parts.every((x) => x.p === me || whole.all.some((o) => o.same && o.slug === paperSlug(papers[x.p]) && o.n === x.q));
    if (covered) continue;
    const times = seriesCount(g.parts.map((x) => papers[x.p]));
    if (times < 2) continue;
    out.parts.set(mine.label, {
      label: g.label, times, checked: g.checked, from: year(papers[g.parts[0].p]), to: year(papers[g.parts[g.parts.length - 1].p]),
      all: g.parts.map((x) => ({ slug: paperSlug(papers[x.p]), name: `${papers[x.p].unit} ${seriesName(papers[x.p], true)}`,
        series: papers[x.p].series, n: x.q, part: x.label, same: true,
        ...(x.p === me ? { here: true as const } : { peek: peekPart(papers[x.p], x.q, x.label) }) })),
    });
  }
  return out;
}
