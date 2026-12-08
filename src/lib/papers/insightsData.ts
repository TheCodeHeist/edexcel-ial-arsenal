/* Build-time only (it reads the registry): each unit's insights file, and the questions a paper shares with
   others of its unit (shown on the paper page). See insights.ts. */
import { PAPER_SUBJECTS } from '../../data/paperSubjects';
import { papersForUnit, isPublished, seriesName, paperSlug, topicList } from './registry';
import { vectors, cosine, clean, SAME, SIMILAR, type InsightCluster, type InsightTopic, type UnitInsights } from './insights';
import type { Paper, PartKind, Subject } from './types';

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

function snip(text: string): string {
  const t = clean(text);
  if (t.length <= 160) return t;
  const cut = t.slice(0, 160);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 100 ? cut.lastIndexOf(' ') : 160)}…`;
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
  };
}

/** The units of a subject with checked questions, for the insights page's picker. */
export function insightUnits(subject: Subject) {
  const s = PAPER_SUBJECTS.find((x) => x.id === subject)!;
  return s.units.map((u) => ({ code: u.code, badge: u.badge, title: u.title, papers: unitPapers(subject, u.code).length }))
    .filter((u) => u.papers > 0);
}

/** For the paper page: by question number, the other papers of its unit with the same or a similar question. */
export interface SeenElsewhere { slug: string; name: string; series: string; n: number; same: boolean; here?: true }

export interface SeenInfo {
  same: number;            // papers with this very question, counting this one
  alike: number;           // papers with this question or one built the same way, counting this one
  from: string;            // the first and last series it was set in: 'Jan 2021', 'Jun 2026'
  to: string;
  all: SeenElsewhere[];    // every appearance, oldest first, this one marked `here`
}

export function seenElsewhere(p: Paper): Map<number, SeenInfo> {
  const papers = unitPapers(p.subject, p.unit);
  const me = papers.findIndex((x) => x.id === p.id);
  const out = new Map<number, SeenInfo>();
  if (me < 0) return out;
  const year = (x: Paper) => seriesName(x, true).replace(/ \(.*\)$/, '');
  for (const c of repeats(p.subject, p.unit, papers).clusters) {
    for (const q of c.qs.filter((x) => x.p === me)) {
      const all = c.qs.map((x) => ({
        slug: paperSlug(papers[x.p]), name: `${papers[x.p].unit} ${seriesName(papers[x.p], true)}`, series: papers[x.p].series,
        n: x.n, same: c.level === 'same' || x.g === q.g, ...(x.p === me ? { here: true as const } : {}),
      }));
      out.set(q.n, { same: all.filter((x) => x.same).length, alike: all.length,
        from: year(papers[c.qs[0].p]), to: year(papers[c.qs[c.qs.length - 1].p]), all });
    }
  }
  return out;
}
