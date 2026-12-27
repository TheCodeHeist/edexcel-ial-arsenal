/* Revision courses (issue #11): a step-by-step route through one unit, so a student who has been taught it can revise
   all of it without missing anything.

   Why a course is mostly built, not written: the spec's own list (registry/<subject>/topics.json) already gives every
   section and every point in order, and the past papers already give practice for nearly every point. So every unit
   of a subject in COURSE_SUBJECTS has a course from day one. What people add lives in one optional file per unit,
   registry/<subject>/courses/<unit>.json, and holds only what can't be built:

     {
       "unit": "WMA11",
       "intro": "One or two sentences for the top of the course.",        (optional)
       "sections": {                                                      (optional; keyed by the spec's group id)
         "P1.1": {
           "recap": { "text": "Markdown with $LaTeX$", "source": "student", "by": { "name": "…", "github": "…" }, "issue": 301 },
           "steps": [
             { "type": "resource", "id": "r42" },                         a video or notes from resources.json
             { "type": "lab", "slug": "graph-lab", "tab": "transform", "why": "Drag a, b and c and watch the curve move." }
           ]
         }
       }
     }

   Rules the build enforces (it throws, so a bad file never ships):
   - the unit and every section id must be the spec's own; the course always covers every spec point of its unit,
     because sections come from topics.json, not from the file;
   - a step points at something that exists on the site: a resource in resources.json, a lab in tools.ts. External
     links go through resources, so they are credited, reviewed and link-checked like any other;
   - a recap says where it came from. `source: "ai"` is a draft written by an AI on a maintainer's call; it is shown,
     labelled, only with `checked: true` (a maintainer read it against the spec). A student's recap can replace an AI
     one: it then becomes `source: "student"` with its writer's credit. Nothing a recap says is a mark-scheme answer.

   A student's progress is kept per spec point, not per step (CourseView.svelte), so editing a course never loses it. */
import type { Subject, TopicPoint } from './types';
import type { Credit } from '../contribute';
import { topicList, partsByTopic, resourcesFor, type Resource } from './registry';
import { TOOLS } from '../../data/tools';
import { renderRecap } from './recap';

/** Subjects whose units have courses. Maths first (owner, 2026-12-27); the others follow one at a time. */
export const COURSE_SUBJECTS: Subject[] = ['maths'];

export type RecapSource = 'ai' | 'student' | 'maintainer';
export interface Recap { text: string; source: RecapSource; by?: Credit; issue?: number; checked?: boolean }
export type Step =
  | { type: 'resource'; id: string }
  | { type: 'lab'; slug: string; tab?: string; why?: string };
export interface CourseFile {
  $comment?: string;
  unit: string;
  intro?: string;
  sections?: Record<string, { recap?: Recap; steps?: Step[] }>;
}

const COURSE_FILES = import.meta.glob<CourseFile>('/registry/*/courses/*.json', { eager: true, import: 'default' });

/* What a page needs, ready to draw. */
export interface CoursePoint { id: string; short: string; text: string; parts: number; marks: number }
export type CourseStep =
  | { type: 'resource'; resource: Resource }
  | { type: 'lab'; title: string; href: string; why?: string };
export interface CourseSection {
  id: string;
  title: string;
  points: CoursePoint[];
  recap?: { html: string; source: RecapSource; by?: Credit };
  steps: CourseStep[];
  /** a mock made only of this section's points */
  practiceHref: string;
}
export interface Course {
  subject: Subject;
  unit: string;
  title: string;
  intro?: string;
  sections: CourseSection[];
  /** the whole unit as a mock, for the end of the course */
  mockHref: string;
}

const fileFor = (subject: Subject, unit: string) => COURSE_FILES[`/registry/${subject}/courses/${unit}.json`];

/** The units of a subject that have a course: every unit in its topic list without practical-skill tags only. */
export function courseUnits(subject: Subject): { code: string; title: string; points: number; sections: number }[] {
  if (!COURSE_SUBJECTS.includes(subject)) return [];
  return (topicList(subject)?.units ?? [])
    .filter((u) => !u.groups.some((g) => g.points.some((p) => p.skill)))
    .map((u) => ({ code: u.code, title: u.title, points: u.groups.reduce((n, g) => n + g.points.length, 0), sections: u.groups.length }));
}

const mockHref = (subject: Subject, unit: string, topics: string[] = []) =>
  `/next/${subject}/mock/?${new URLSearchParams({ unit, ...(topics.length ? { topics: topics.join(',') } : {}) })}`;

export function courseFor(subject: Subject, unit: string): Course | undefined {
  const u = topicList(subject)?.units.find((x) => x.code === unit);
  if (!u || !courseUnits(subject).some((x) => x.code === unit)) return undefined;
  const file = fileFor(subject, unit);
  const parts = partsByTopic(subject);
  const point = (p: TopicPoint): CoursePoint => {
    const got = parts.get(p.id) ?? [];
    return { id: p.id, short: p.short, text: p.text, parts: got.length, marks: got.reduce((n, x) => n + x.part.marks, 0) };
  };
  const sections = u.groups.map((g): CourseSection => {
    const own = file?.sections?.[g.id];
    const recap = own?.recap && (own.recap.source !== 'ai' || own.recap.checked)
      ? { html: renderRecap(own.recap.text), source: own.recap.source, by: own.recap.by } : undefined;
    const steps = (own?.steps ?? []).map((s): CourseStep => {
      if (s.type === 'resource') return { type: 'resource', resource: resourcesFor(subject).find((r) => r.id === s.id)! };
      const tool = TOOLS.find((t) => t.slug === s.slug)!;
      return { type: 'lab', title: tool.title, href: `/next/${tool.subject}/${tool.slug}/${s.tab ? `#${s.tab}` : ''}`, why: s.why };
    });
    return { id: g.id, title: g.title, points: g.points.map(point), recap, steps, practiceHref: mockHref(subject, unit, g.points.map((p) => p.id)) };
  });
  return { subject, unit, title: u.title, intro: file?.intro, sections, mockHref: mockHref(subject, unit) };
}

/* Checked once at build time: a hand-edited course file that points at nothing fails the build instead of shipping a
   step that leads nowhere. */
for (const [path, file] of Object.entries(COURSE_FILES)) {
  const m = /^\/registry\/([^/]+)\/courses\/([^/]+)\.json$/.exec(path);
  const subject = m?.[1] as Subject;
  const fail = (why: string) => { throw new Error(`${path}: ${why}`); };
  if (!m || !COURSE_SUBJECTS.includes(subject)) fail(`courses are not on for ${m?.[1]} (COURSE_SUBJECTS in src/lib/papers/courses.ts)`);
  if (file.unit !== m![2]) fail(`"unit" must be ${m![2]}, the file's own name`);
  const unit = topicList(subject)?.units.find((u) => u.code === file.unit);
  if (!unit || !courseUnits(subject).some((u) => u.code === file.unit)) fail(`${file.unit} has no course`);
  const resources = new Set(resourcesFor(subject).map((r) => r.id));
  for (const [id, sec] of Object.entries(file.sections ?? {})) {
    if (!unit!.groups.some((g) => g.id === id)) fail(`section ${id} is not one of ${file.unit}'s spec sections`);
    const r = sec.recap;
    if (r) {
      if (!['ai', 'student', 'maintainer'].includes(r.source)) fail(`section ${id}: recap "source" must be ai, student or maintainer`);
      if (r.source === 'student' && !r.by) fail(`section ${id}: a student's recap needs "by", so its writer is credited`);
      if (typeof r.text !== 'string' || !r.text.trim()) fail(`section ${id}: the recap is empty`);
    }
    for (const s of sec.steps ?? []) {
      if (s.type === 'resource') { if (!resources.has(s.id)) fail(`section ${id}: no resource ${s.id} in ${subject}/resources.json`); }
      else if (s.type === 'lab') { if (!TOOLS.some((t) => t.slug === s.slug)) fail(`section ${id}: no lab called ${s.slug} in src/data/tools.ts`); }
      else fail(`section ${id}: a step's "type" must be resource or lab`);
    }
  }
}
