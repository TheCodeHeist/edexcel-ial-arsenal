/* Revision courses (issue #11): a course per unit, laid out like any online course (sections of lessons, a player,
   progress), for students who have been taught the unit and want to revise all of it.

   Everything in a course is written by the community or drafted by AI on a maintainer's call: the course itself, its
   lessons, its quizzes. The site only puts it together. A unit can have several courses, by different people (a quick
   run-through, a full revision), and each is one file, registry/<subject>/courses/<unit>/<course id>.json:

     {
       "title": "Pure 1, start to finish",
       "intro": "What this course is and who it's for.",
       "by": [{ "name": "…", "github": "…" }],                    who made the course; tagged when someone suggests a fix
       "from": "quick-p1",                                         (optional) the course of the same unit it began as a copy of
       "sections": [
         { "title": "Algebra and functions", "lessons": [
           { "id": "indices", "title": "Laws of indices", "points": ["P1.1.1"], "minutes": 12,
             "source": "student", "by": { "name": "…" },
             "blocks": [
               { "type": "heading", "level": 2, "text": "Multiplying powers" },
               { "type": "text", "text": "Markdown with $LaTeX$" },
               { "type": "resource", "resource": "r42" },
               { "type": "table", "rows": [["Rule", "Example"], ["$a^m a^n = a^{m+n}$", "$2^3 \\times 2^2 = 2^5$"]] },
               { "type": "heading", "level": 3, "text": "Check" },
               { "type": "quiz", "questions": [{ "q": "…", "options": ["…", "…"], "answer": 0, "why": "…" }] },
               { "type": "lab", "slug": "graph-lab", "tab": "…" },
               { "type": "practice", "points": ["P1.1.1", "P1.1.2"] },
               { "type": "paper", "paper": "WMA11_2025_10" }
             ] }
         ] }
       ]
     }

   Everything in a course has a place in one tree, in order: course, sections, lessons, then each lesson's blocks,
   where a heading holds what follows it (courseRules.ts). Blocks: `heading` (level 2 or 3) and `text` (Markdown and
   maths) and `table` are written for the course; `resource` is a video or notes from resources.json (so it's
   credited, reviewed and link-checked like any other resource, and a YouTube video plays on the page); `quiz` is a
   short check with a reason for every answer; `lab` opens one of our labs; `practice` is the real past-paper
   questions on its spec points, with a mock made only of them; `paper` is one of the unit's past papers, whole,
   with the videos that work through it whole or one question at a time (walkthroughs.json, credited to their channel). A lesson's icon is what it mostly is (lessonKind()).

   Who wrote what is never hidden. Every lesson with words or a quiz in it says where it came from: `source` is
   "student", "maintainer" or "ai". AI drafts are made only on a maintainer's call, are labelled on the page, and show
   only once a maintainer has read them (`checked: true`); a student who rewrites one replaces it, with their own
   credit. A quiz is a revision check written for the course, never a mark scheme: nothing in it is presented as
   Pearson's.

   Which course a unit recommends is a maintainer's choice, not a maker's, so it lives in its own file,
   registry/<subject>/courses/recommended.json ({ "WMA11": "<course id>" }). The others follow it, the ones covering
   most of the spec first. Fixes to a course are suggestions like any other: its makers are tagged so they can weigh
   in, and a maintainer decides.

   The build fails on a file that points at nothing or breaks a rule (the checks at the bottom). A course's and a
   lesson's ids never change once published, because the student's progress is kept by them (progress.svelte.ts). */
import type { Subject, Paper } from './types';
import type { Credit } from '../contribute';
import { topicList, partsByTopic, resourcesFor, papersForUnit, paperSlug, walkthroughsFor, paperWalkthroughs, hasMarkScheme, type Resource, type Walkthrough, type TaggedPart } from './registry';
import { TOOLS } from '../../data/tools';
import { renderLessonText, renderLessonLine } from './lessonText';

/** Subjects with courses. Maths came first (owner, 2026-12-27); every subject is open to the community's courses
    since 2026-12-28 (owner), while maintainers build the recommended ones. */
export const COURSE_SUBJECTS: Subject[] = ['physics', 'chemistry', 'biology', 'maths'];

import { courseProblems, lessonKind, type Block, type CourseFile, type LessonFile, type LessonKind, type Source } from './courseRules';
export type { CourseFile, LessonFile, Source };

const COURSE_FILES = import.meta.glob<CourseFile>('/registry/*/courses/*/*.json', { eager: true, import: 'default' });
/* The teachers' channels (registry/teachers.json): a course names its teachers first, linked to their channel. */
const TEACHER_LINKS = Object.values(import.meta.glob<Record<string, string>>('/registry/teachers.json', { eager: true, import: 'default' }))[0] ?? {};
const teacherUrl = (name: string): string | undefined => (name.startsWith('$') ? undefined : TEACHER_LINKS[name]);
const RECOMMENDED = import.meta.glob<Record<string, string>>('/registry/*/courses/recommended.json', { eager: true, import: 'default' });
const recommendedFor = (subject: Subject, unit: string) => RECOMMENDED[`/registry/${subject}/courses/recommended.json`]?.[unit];

/* What a page needs, ready to draw. */
export type LessonType = LessonKind;
export interface Origin { source: Source; by?: Credit }
/** A quiz's questions and options as HTML (they hold maths), with the words alone for screen readers. */
export type QuizView = { q: string; options: { html: string; text: string }[]; answer: number; why?: string }[];
/** One block of a lesson, ready to draw. */
export type BlockView =
  | { type: 'heading'; level: 2 | 3; html: string; anchor: string }
  | { type: 'text'; html: string }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'resource'; resource?: Resource }
  | { type: 'quiz'; quiz: QuizView }
  | { type: 'lab'; title: string; href: string }
  | { type: 'practice'; points: { id: string; short: string; parts: number }[]; mockHref: string; set: TaggedPart[]; marks: number }
  | { type: 'paper'; name: string; href: string; marks: number; minutes: number; ms: boolean;
      whole: Walkthrough[]; questions: { number: number; marks: number; href: string; topics: string[]; videos: Walkthrough[] }[] };
export interface Lesson {
  id: string;
  /** progress key: '<unit>/<course>/<lesson>' */
  key: string;
  /** what it mostly is, for its icon and label */
  type: LessonType;
  title: string;
  href: string;
  minutes?: number;
  points: { id: string; short: string; parts: number }[];
  blocks: BlockView[];
  /** the one video or notes, when that's what the lesson is (its label says Video or Reading) */
  resource?: Resource;
  origin?: Origin;
}
/** A course's teacher: their lesson videos in it, and the past papers in it they work through. */
export interface Teacher { name: string; url?: string; videos: number; papers: number }
export interface Course {
  subject: Subject;
  unit: string;
  /** the course's id: its file's name */
  id: string;
  /** the course's own title */
  title: string;
  /** the unit's title, as the spec gives it */
  unitTitle: string;
  intro?: string;
  recommended: boolean;
  /** the course it began as a copy of */
  from?: { title: string; href: string };
  by: Credit[];
  /** whose videos the course is made of, the one with most videos first: the course's teachers, as students see it.
      `by` is who put the course together. */
  teachers: Teacher[];
  /** how it teaches, for comparing a unit's courses at a glance: its video lessons' usual length, and how many past
      papers it works through whole */
  style: { videoMinutes?: number; papers: number };
  sections: { title: string; lessons: Lesson[] }[];
  lessons: Lesson[];
  /** the unit's spec points no lesson covers yet */
  gaps: { id: string; short: string }[];
  points: number;
  minutes: number;
  /** the whole unit as a mock, for the end */
  mockHref: string;
  href: string;
}

/** What a lesson type is called on the page, and its icon. */
export const LESSON_TYPES: Record<LessonType, { label: string; icon: 'play' | 'notebook' | 'quiz' | 'flask' | 'pencil' | 'paper' }> = {
  resource: { label: 'Video', icon: 'play' },
  article: { label: 'Lesson', icon: 'notebook' },
  quiz: { label: 'Quiz', icon: 'quiz' },
  lab: { label: 'Lab', icon: 'flask' },
  practice: { label: 'Practice', icon: 'pencil' },
  paper: { label: 'Past paper', icon: 'paper' },
};
/** A resource lesson is called what its resource is. */
export const lessonLabel = (l: Lesson) =>
  l.type === 'resource' && l.resource && l.resource.type !== 'video' && l.resource.type !== 'lecture' ? 'Reading' : LESSON_TYPES[l.type].label;
export const lessonIcon = (l: Lesson) => (lessonLabel(l) === 'Reading' ? 'notebook' : LESSON_TYPES[l.type].icon);

/** A course's teaching style in a few words, from its videos' usual length: "Short videos, about 9 min". */
export function styleWords(c: Course): string {
  const m = c.style.videoMinutes;
  if (m === undefined) return c.style.papers ? 'Past papers only' : 'Written lessons';
  return m <= 15 ? `Short videos, about ${m} min` : m >= 30 ? `Long lessons, about ${m} min` : `Videos about ${m} min`;
}

/** Origins, in words: "Written by a student", "AI draft, checked by a maintainer". */
export const ORIGIN_WORDS: Record<Source, string> = {
  student: 'Written by a student', maintainer: 'Written by a maintainer', ai: 'AI draft, checked by a maintainer',
};

/** The units of a subject that can have a course: content units only (no practical-skills units). */
export function courseUnits(subject: Subject): { code: string; title: string; points: number }[] {
  if (!COURSE_SUBJECTS.includes(subject)) return [];
  return (topicList(subject)?.units ?? [])
    .filter((u) => !u.groups.some((g) => g.points.some((p) => p.skill)))
    .map((u) => ({ code: u.code, title: u.title, points: u.groups.reduce((n, g) => n + g.points.length, 0) }));
}

/** Every course of a unit, as [id, file]. */
const filesFor = (subject: Subject, unit: string) => Object.entries(COURSE_FILES)
  .flatMap(([path, f]) => { const m = /^\/registry\/([^/]+)\/courses\/([^/]+)\/([^/]+)\.json$/.exec(path); return m && m[1] === subject && m[2] === unit ? [[m[3], f] as const] : []; });
const mockHref = (subject: Subject, unit: string, topics: string[] = []) =>
  `/next/${subject}/mock/?${new URLSearchParams({ unit, ...(topics.length ? { topics: topics.join(',') } : {}) })}`;
/** '2025-10' → 'October 2025' */
const seriesName = (s: string) => `${({ '01': 'January', '05': 'May', '06': 'June', '10': 'October', '11': 'November' } as Record<string, string>)[s.slice(5)] ?? s.slice(5)} ${s.slice(0, 4)}`;
/** 'October 2025 paper', 'June 2025 paper A': what a past paper is called in a course. */
export const paperName = (p: Paper) => `${seriesName(p.series)} paper${p.variant ? ` ${p.variant}` : ''}`;
/* About 200 words a minute; LaTeX and Markdown marks don't count. */
const readMinutes = (text: string) => Math.max(1, Math.round(text.replace(/\$[^$]*\$/g, ' x ').split(/\s+/).filter(Boolean).length / 200));
/* AI drafts show only once a maintainer has read them. */
const shown = (l: LessonFile) => l.source !== 'ai' || l.checked === true;
const slugOf = (text: string) => text.toLowerCase().replace(/\$[^$]*\$/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'part';

/** How big a practice lesson's own set of questions is (practiceSet in courseFor). */
const PRACTICE_PARTS = 8;
const PRACTICE_MARKS = 30;

/** A unit's courses: the recommended one first, then the ones covering most of the spec. Empty if nobody has built one. */
export function coursesFor(subject: Subject, unit: string): Course[] {
  return filesFor(subject, unit).map(([id]) => courseFor(subject, unit, id)!)
    .sort((a, b) => Number(b.recommended) - Number(a.recommended) || a.gaps.length - b.gaps.length || b.lessons.length - a.lessons.length || a.title.localeCompare(b.title));
}

/** One course, or undefined if there's no such file. */
export function courseFor(subject: Subject, unit: string, id: string): Course | undefined {
  const file = filesFor(subject, unit).find(([x]) => x === id)?.[1];
  const u = topicList(subject)?.units.find((x) => x.code === unit);
  if (!file || !u) return undefined;
  const all = u.groups.flatMap((g) => g.points);
  const parts = partsByTopic(subject);
  const unitHref = `/next/${subject}/courses/${unit.toLowerCase()}/`;
  const base = `${unitHref}${id}/`;
  const point = (id: string) => ({ id, short: all.find((p) => p.id === id)?.short ?? id, parts: parts.get(id)?.length ?? 0 });

  /* A practice lesson's own set of questions, done inside the lesson: a few real past-paper parts on its spec points,
     taking each point in turn so every one gets a question, the unit's own papers first, newest first but spread over several papers, only parts whose mark scheme is out
     (the student marks themselves against it), and no part twice. It stops at PRACTICE_PARTS parts or about
     PRACTICE_MARKS marks, so a set takes half an hour or so; the rest stay a mock away. */
  const practiceSet = (ids: string[]): TaggedPart[] => {
    // the unit's own papers first (a WPH11 point is also asked in WPH14 papers, in a harder setting), then the others
    const pools = ids.map((id) => { const all = (parts.get(id) ?? []).filter((x) => x.paper.source.ms); return [...all.filter((x) => x.paper.unit === unit), ...all.filter((x) => x.paper.unit !== unit)]; });
    const out: TaggedPart[] = [];
    const seen = new Set<string>();
    const used = new Set<string>();
    const key = (x: TaggedPart) => `${x.paper.id}/${x.part.label}`;
    let marks = 0;
    for (let added = true; added && out.length < PRACTICE_PARTS && marks < PRACTICE_MARKS;) {
      added = false;
      for (const pool of pools) {
        if (out.length >= PRACTICE_PARTS || marks >= PRACTICE_MARKS) break;
        // newest first, but a paper not used yet before one that is, so a set spreads over several papers
        const x = pool.find((y) => !seen.has(key(y)) && !used.has(y.paper.id)) ?? pool.find((y) => !seen.has(key(y)));
        if (!x) continue;
        seen.add(key(x)); used.add(x.paper.id); out.push(x); marks += x.part.marks; added = true;
      }
    }
    return out;
  };

  const resources = resourcesFor(subject);
  const papers = papersForUnit(subject, unit);
  // One maker per course: a past paper in a course plays only the walkthroughs of the channels the course is made of
  // (its videos' makers), so another channel's video of the same paper never turns up in it. A course made only of
  // past papers names no channel, so it shows every channel's walkthroughs.
  // Some papers (June 2021 to January 2023) have no exam length stored; a unit's papers all last as long, so use theirs.
  const lengths = papers.map((p) => p.durationMin).filter(Boolean);
  const usual = lengths.sort((a, b) => lengths.filter((x) => x === b).length - lengths.filter((x) => x === a).length)[0] ?? 0;
  const own = new Set(file.sections.flatMap((sec) => sec.lessons.flatMap((l) => l.blocks.flatMap((b) =>
    b.type === 'resource' ? [resources.find((r) => r.id === b.resource)?.creator ?? ''] : []))).filter(Boolean));
  const ours = (vs: Walkthrough[]) => (own.size ? vs.filter((v) => own.has(v.maker.name)) : vs);
  const view = (b: Block, i: number): BlockView => {
    switch (b.type) {
      case 'heading': return { type: 'heading', level: b.level, html: renderLessonLine(b.text), anchor: `${slugOf(b.text)}-${i + 1}` };
      case 'text': return { type: 'text', html: renderLessonText(b.text) };
      case 'table': return { type: 'table', head: b.rows[0].map(renderLessonLine), rows: b.rows.slice(1).map((r) => r.map(renderLessonLine)) };
      case 'resource': return { type: 'resource', resource: resources.find((r) => r.id === b.resource) };
      case 'quiz': return { type: 'quiz', quiz: b.questions.map((x) => ({ q: renderLessonText(x.q), answer: x.answer, why: x.why && renderLessonText(x.why),
        options: x.options.map((o) => ({ html: renderLessonLine(o), text: o.replace(/\$/g, '') })) })) };
      case 'lab': { const t = TOOLS.find((x) => x.slug === b.slug)!; return { type: 'lab', title: t.title, href: `/next/${t.subject}/${t.slug}/${b.tab ? `#${b.tab}` : ''}` }; }
      case 'practice': { const set = practiceSet(b.points); return { type: 'practice', points: b.points.map(point), mockHref: mockHref(subject, unit, b.points), set, marks: set.reduce((n, x) => n + x.part.marks, 0) }; }
      case 'paper': {
        const p = papers.find((x) => x.id === b.paper)!;
        const href = `/next/${subject}/papers/${paperSlug(p)}/`;
        return { type: 'paper', name: paperName(p), href, marks: p.totalMarks, minutes: p.durationMin || usual, ms: hasMarkScheme(p), whole: ours(paperWalkthroughs(p)),
                 questions: p.questions.map((q) => ({ number: q.number, marks: q.marks, href: `${href}#q${q.number}`, videos: ours(walkthroughsFor(p, q)),
                   topics: [...new Set(q.parts.flatMap((x) => x.topics ?? []))].map((t) => all.find((x) => x.id === t)?.short ?? t) })) };
      }
    }
  };
  const sections = file.sections.map((sec) => ({
    title: sec.title,
    lessons: sec.lessons.filter(shown).map((l): Lesson => {
      const blocks = l.blocks.map(view);
      const type = lessonKind(l.blocks);
      // without a time given: reading at about 200 words a minute, plus a little for each quiz question
      const words = l.blocks.flatMap((b) => (b.type === 'text' ? [b.text] : b.type === 'table' ? b.rows.flat() : [])).join(' ');
      const questions = l.blocks.reduce((n, b) => n + (b.type === 'quiz' ? b.questions.length : 0), 0);
      // a past paper takes its exam time; a practice set about a minute a mark, plus a few minutes to mark it
      const paper = blocks.reduce((n, b) => n + (b.type === 'paper' ? b.minutes : b.type === 'practice' && b.set.length ? b.marks + Math.ceil(b.set.length / 2) : 0), 0);
      const guess = words.trim() || questions || paper ? (words.trim() ? readMinutes(words) : 0) + Math.round(questions * 0.75) + paper : undefined;
      const one = type === 'resource' ? blocks.find((b) => b.type === 'resource') : undefined;
      return { id: l.id, key: `${unit}/${id}/${l.id}`, type, title: l.title, href: `${base}${l.id}/`,
               minutes: l.minutes ?? (guess || undefined), points: (l.points ?? []).map(point), blocks,
               ...(one?.type === 'resource' && one.resource ? { resource: one.resource } : {}),
               ...(l.source ? { origin: { source: l.source, by: l.by } } : {}) };
    }),
  })).filter((s) => s.lessons.length);
  const lessons = sections.flatMap((s) => s.lessons);
  const covered = new Set(lessons.flatMap((l) => [...l.points, ...l.blocks.flatMap((b) => (b.type === 'practice' ? b.points : []))].map((p) => p.id)));
  // Its teachers: every video's maker, with how many of the lessons' videos are theirs and how many of the course's
  // past papers they work through. Notes (not videos) don't make someone a teacher of the course.
  const vids = new Map<string, Set<string>>();
  const pprs = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, name: string, x: string) => { if (!m.has(name)) m.set(name, new Set()); m.get(name)!.add(x); };
  const links = new Map<string, string>();
  for (const b of lessons.flatMap((l) => l.blocks)) {
    if (b.type === 'resource' && b.resource && (b.resource.type === 'video' || b.resource.type === 'lecture')) add(vids, b.resource.creator, b.resource.id);
    if (b.type === 'paper') for (const v of [...b.whole, ...b.questions.flatMap((q) => q.videos)]) { add(pprs, v.maker.name, b.href); links.set(v.maker.name, v.maker.url); }
  }
  const teachers = [...new Set([...vids.keys(), ...pprs.keys()])]
    .map((name) => ({ name, url: teacherUrl(name) ?? links.get(name), videos: vids.get(name)?.size ?? 0, papers: pprs.get(name)?.size ?? 0 }))
    .sort((a, b) => b.videos + b.papers - a.videos - a.papers || a.name.localeCompare(b.name));
  // the middle length of its video lessons (not the mean: one long review video would pull it up)
  const lengths2 = lessons.filter((l) => l.type === 'resource' && lessonLabel(l) === 'Video' && l.minutes).map((l) => l.minutes!).sort((a, b) => a - b);
  const style = { videoMinutes: lengths2.length ? lengths2[Math.floor(lengths2.length / 2)] : undefined,
    papers: lessons.reduce((n, l) => n + l.blocks.filter((b) => b.type === 'paper').length, 0) };
  const from = file.from ? filesFor(subject, unit).find(([x]) => x === file.from) : undefined;
  return {
    subject, unit, id, title: file.title, unitTitle: u.title, intro: file.intro, by: file.by ?? [], teachers, style, sections, lessons,
    recommended: recommendedFor(subject, unit) === id,
    from: from && { title: from[1].title, href: `${unitHref}${from[0]}/` },
    gaps: all.filter((p) => !covered.has(p.id)).map((p) => ({ id: p.id, short: p.short })),
    points: all.length, minutes: lessons.reduce((n, l) => n + (l.minutes ?? 0), 0),
    mockHref: mockHref(subject, unit), href: base,
  };
}

/** What the rules need to know about a unit (courseRules.ts), for the build and for the builder page. */
export function ruleContext(subject: Subject, unit: string, id: string) {
  return {
    unit, id,
    points: new Set(topicList(subject)?.units.find((u) => u.code === unit)?.groups.flatMap((g) => g.points.map((p) => p.id)) ?? []),
    resources: new Set(resourcesFor(subject).map((r) => r.id)),
    labs: new Set(TOOLS.map((t) => t.slug)),
    papers: new Set(papersForUnit(subject, unit).map((p) => p.id)),
    siblings: new Set(filesFor(subject, unit).map(([x]) => x).filter((x) => x !== id)),
  };
}

/** A subject's course files as written, for the builder to open: [unit, id, file]. */
export function courseFiles(subject: Subject): { unit: string; id: string; file: CourseFile }[] {
  return Object.entries(COURSE_FILES).flatMap(([path, file]) => {
    const m = /^\/registry\/([^/]+)\/courses\/([^/]+)\/([^/]+)\.json$/.exec(path);
    return m && m[1] === subject ? [{ unit: m[2], id: m[3], file }] : [];
  });
}

/** Everyone credited anywhere in a course, once each: its builders, then each lesson's writer. */
export function courseCredits(c: Course): Credit[] {
  const all = [...c.by, ...c.lessons.flatMap((l) => (l.origin?.by ? [l.origin.by] : [])), ...c.lessons.flatMap((l) => (l.resource?.by ? [l.resource.by] : []))];
  return [...new Map(all.map((x) => [x.github ?? x.name, x])).values()];
}

/* Checked once at build time with the same rules the course builder uses (courseRules.ts): a course file that points
   at nothing, or breaks a rule, fails the build. */
for (const [path, file] of Object.entries(COURSE_FILES)) {
  const m = /^\/registry\/([^/]+)\/courses\/([^/]+)\/([^/]+)\.json$/.exec(path);
  const subject = m?.[1] as Subject;
  const unit = m?.[2] ?? '';
  const fail = (why: string): never => { throw new Error(`${path}: ${why}`); };
  if (!m || !COURSE_SUBJECTS.includes(subject)) fail(`courses are not on for ${m?.[1]} (COURSE_SUBJECTS in src/lib/papers/courses.ts)`);
  if (!courseUnits(subject).some((u) => u.code === unit)) fail(`${unit} is not a unit that can have a course (the folder must be its code, e.g. WMA11)`);
  const problems = courseProblems(file, ruleContext(subject, unit, m![3]));
  if (problems.length) fail(problems.join('; '));
}
for (const [path, rec] of Object.entries(RECOMMENDED)) {
  const subject = /^\/registry\/([^/]+)\//.exec(path)![1] as Subject;
  for (const [unit, id] of Object.entries(rec)) {
    if (unit.startsWith('$')) continue;
    if (!filesFor(subject, unit).some(([x]) => x === id)) throw new Error(`${path}: ${unit} has no course called ${id}`);
  }
}
