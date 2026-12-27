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
           { "id": "indices-video", "type": "resource", "title": "Laws of indices", "resource": "r42", "points": ["P1.1.1"], "minutes": 9 },
           { "id": "indices", "type": "article", "title": "Indices in one page", "points": ["P1.1.1"], "text": "Markdown with $LaTeX$",
             "source": "student", "by": { "name": "…" } },
           { "id": "indices-quiz", "type": "quiz", "title": "Check: indices", "points": ["P1.1.1"], "source": "ai", "checked": true,
             "questions": [{ "q": "…", "options": ["…", "…"], "answer": 0, "why": "…" }] },
           { "id": "indices-lab", "type": "lab", "title": "See it on a graph", "slug": "graph-lab", "tab": "…", "text": "What to try.", "points": [] },
           { "id": "indices-practice", "type": "practice", "title": "Past-paper questions", "points": ["P1.1.1", "P1.1.2"] }
         ] }
       ]
     }

   Lesson types: `resource` is a video or notes from resources.json (so it's credited, reviewed and link-checked like
   any other resource, and a YouTube video plays on the page); `article` is words written for the course; `quiz` is
   a short check with a reason for every answer; `lab` opens one of our labs; `practice` is the real past-paper
   questions on its spec points, with a mock made only of them.

   Who wrote what is never hidden. Every article and quiz says where it came from: `source` is "student",
   "maintainer" or "ai". AI drafts are made only on a maintainer's call, are labelled on the page, and show only once
   a maintainer has read them (`checked: true`); a student who rewrites one replaces it, with their own credit.
   A quiz is a revision check written for the course, never a mark scheme: nothing in it is presented as Pearson's.

   Which course a unit recommends is a maintainer's choice, not a maker's, so it lives in its own file,
   registry/<subject>/courses/recommended.json ({ "WMA11": "<course id>" }). The others follow it, the ones covering
   most of the spec first. Fixes to a course are suggestions like any other: its makers are tagged so they can weigh
   in, and a maintainer decides.

   The build fails on a file that points at nothing or breaks a rule (the checks at the bottom). A course's and a
   lesson's ids never change once published, because the student's progress is kept by them (progress.svelte.ts). */
import type { Subject } from './types';
import type { Credit } from '../contribute';
import { topicList, partsByTopic, resourcesFor, type Resource } from './registry';
import { TOOLS } from '../../data/tools';
import { renderLessonText, renderLessonLine } from './lessonText';

/** Subjects with courses. Maths first (owner, 2026-12-27); the others follow one at a time. */
export const COURSE_SUBJECTS: Subject[] = ['maths'];

import { courseProblems, type CourseFile, type LessonFile, type Source } from './courseRules';
export type { CourseFile, LessonFile, Source };

const COURSE_FILES = import.meta.glob<CourseFile>('/registry/*/courses/*/*.json', { eager: true, import: 'default' });
const RECOMMENDED = import.meta.glob<Record<string, string>>('/registry/*/courses/recommended.json', { eager: true, import: 'default' });
const recommendedFor = (subject: Subject, unit: string) => RECOMMENDED[`/registry/${subject}/courses/recommended.json`]?.[unit];

/* What a page needs, ready to draw. */
export type LessonType = LessonFile['type'];
export interface Origin { source: Source; by?: Credit }
export interface Lesson {
  id: string;
  /** progress key: '<unit>/<course>/<lesson>' */
  key: string;
  type: LessonType;
  title: string;
  href: string;
  minutes?: number;
  points: { id: string; short: string; parts: number }[];
  resource?: Resource;
  html?: string;
  origin?: Origin;
  /** questions and options as HTML (they hold maths), with the words alone for screen readers */
  quiz?: { q: string; options: { html: string; text: string }[]; answer: number; why?: string }[];
  lab?: { title: string; href: string };
  mockHref?: string;
}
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
export const LESSON_TYPES: Record<LessonType, { label: string; icon: 'play' | 'notebook' | 'quiz' | 'flask' | 'pencil' }> = {
  resource: { label: 'Video', icon: 'play' },
  article: { label: 'Lesson', icon: 'notebook' },
  quiz: { label: 'Quiz', icon: 'quiz' },
  lab: { label: 'Lab', icon: 'flask' },
  practice: { label: 'Practice', icon: 'pencil' },
};
/** A resource lesson is called what its resource is. */
export const lessonLabel = (l: Lesson) =>
  l.type === 'resource' && l.resource && l.resource.type !== 'video' && l.resource.type !== 'lecture' ? 'Reading' : LESSON_TYPES[l.type].label;
export const lessonIcon = (l: Lesson) => (lessonLabel(l) === 'Reading' ? 'notebook' : LESSON_TYPES[l.type].icon);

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
/* About 200 words a minute; LaTeX and Markdown marks don't count. */
const readMinutes = (text: string) => Math.max(1, Math.round(text.replace(/\$[^$]*\$/g, ' x ').split(/\s+/).filter(Boolean).length / 200));
/* AI drafts show only once a maintainer has read them. */
const shown = (l: LessonFile) => !('source' in l) || l.source !== 'ai' || l.checked === true;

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

  const sections = file.sections.map((sec) => ({
    title: sec.title,
    lessons: sec.lessons.filter(shown).map((l): Lesson => {
      const out: Lesson = { id: l.id, key: `${unit}/${id}/${l.id}`, type: l.type, title: l.title, href: `${base}${l.id}/`,
                            minutes: l.minutes, points: (l.points ?? []).map(point) };
      if (l.type === 'resource') out.resource = resourcesFor(subject).find((r) => r.id === l.resource);
      if (l.type === 'article') { out.html = renderLessonText(l.text); out.minutes ??= readMinutes(l.text); }
      if (l.type === 'lab') {
        const t = TOOLS.find((x) => x.slug === l.slug)!;
        out.lab = { title: t.title, href: `/next/${t.subject}/${t.slug}/${l.tab ? `#${l.tab}` : ''}` };
        if (l.text) out.html = renderLessonText(l.text);
      }
      if (l.type === 'quiz') {
        out.quiz = l.questions.map((x) => ({ q: renderLessonText(x.q), answer: x.answer, why: x.why && renderLessonText(x.why),
          options: x.options.map((o) => ({ html: renderLessonLine(o), text: o.replace(/\$/g, '') })) }));
        out.minutes ??= Math.max(1, Math.round(l.questions.length * 0.75));
      }
      if (l.type === 'practice') out.mockHref = mockHref(subject, unit, l.points ?? []);
      if ('source' in l) out.origin = { source: l.source, by: l.by };
      return out;
    }),
  })).filter((s) => s.lessons.length);
  const lessons = sections.flatMap((s) => s.lessons);
  const covered = new Set(lessons.flatMap((l) => l.points.map((p) => p.id)));
  const from = file.from ? filesFor(subject, unit).find(([x]) => x === file.from) : undefined;
  return {
    subject, unit, id, title: file.title, unitTitle: u.title, intro: file.intro, by: file.by ?? [], sections, lessons,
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
