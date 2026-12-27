/* A course being written in the course builder (issue #11), and where it's kept.

   There are no accounts or server, so a draft is kept three ways (docs/decisions.md): in this browser as it's typed
   (arsenal-course-drafts-<subject>, so the Settings backup file carries it too), in a draft file the writer saves
   and opens on another device, and, once sent and approved, as the live course itself.

   While it's being written a lesson is one flat record holding every field any lesson type can have, so switching a
   lesson's type never throws away what was typed. toFile() turns the draft into a clean course file, keeping only
   each lesson's own fields; that is what the rules check (courseRules.ts) and what will be sent. */
import { store } from '../../../lib/util';
import { slugify, type CourseFile, type LessonFile, type NewLink, type QuizQuestion, type Source } from '../../../lib/papers/courseRules';
import type { Credit } from '../../../lib/contribute';

export type LessonType = LessonFile['type'];
export interface EditLesson {
  /** this lesson's place in the editor, stable while it's open */
  uid: string;
  id: string;
  /** the id was in the live course, so it can't change (students' progress is kept by it) */
  locked: boolean;
  type: LessonType;
  title: string;
  points: string[];
  minutes?: number;
  resource?: string;
  link?: NewLink;
  text: string;
  source?: Source;
  by?: Credit;
  checked?: boolean;
  questions: QuizQuestion[];
  slug: string;
  tab: string;
}
export interface EditSection { uid: string; title: string; lessons: EditLesson[] }
export interface Draft {
  /** where it's kept: '<unit>/<course id>' for an edit, '<unit>/new-<time>' for a new course */
  key: string;
  subject: string;
  unit: string;
  /** the live course being edited, if any */
  base?: string;
  /** the course id: locked when editing a live course */
  id: string;
  title: string;
  intro: string;
  from?: string;
  by: Credit[];
  sections: EditSection[];
  /** the writer, for the credits */
  you: Credit;
  updated: number;
  /** when it was last sent for review */
  sent?: number;
}

let n = 0;
export const uid = () => `${Date.now().toString(36)}-${(n++).toString(36)}`;

export function blankLesson(type: LessonType, title = ''): EditLesson {
  // who wrote it is filled in from the writer's name when the file is made (toFile), so a name typed later still counts
  return { uid: uid(), id: '', locked: false, type, title, points: [], text: '', questions: type === 'quiz' ? [blankQuestion()] : [], slug: '', tab: '',
           ...(type === 'article' || type === 'quiz' ? { source: 'student' as const } : {}) };
}
export const blankQuestion = (): QuizQuestion => ({ q: '', options: ['', ''], answer: -1, why: '' });

/** A live course file, opened to suggest changes to it, or copied to start someone's own version of it. A copy is a
    new course: new key, no id yet (it comes from the title), no makers but the writer, and "based on" the original. */
export function fromFile(subject: string, unit: string, id: string, file: CourseFile, you: Credit, copy = false): Draft {
  return {
    key: copy ? `${unit}/new-${Date.now().toString(36)}` : `${unit}/${id}`, subject, unit, base: copy ? undefined : id, id: copy ? '' : id,
    title: copy ? `${file.title} (my version)` : file.title, intro: file.intro ?? '', from: copy ? id : file.from,
    by: copy ? [] : [...(file.by ?? [])], you, updated: Date.now(),
    sections: file.sections.map((s) => ({ uid: uid(), title: s.title, lessons: s.lessons.map((l): EditLesson => {
      const x = l as LessonFile & Partial<{ resource: string; link: NewLink; text: string; source: Source; by: Credit; checked: boolean; questions: QuizQuestion[]; slug: string; tab: string }>;
      return { uid: uid(), id: l.id, locked: !copy, type: l.type, title: l.title, points: [...(l.points ?? [])], minutes: l.minutes,
               resource: x.resource, link: x.link, text: x.text ?? '', source: x.source, by: x.by, checked: x.checked,
               questions: (x.questions ?? []).map((q) => ({ ...q, options: [...q.options], why: q.why ?? '' })), slug: x.slug ?? '', tab: x.tab ?? '' };
    }) })),
  };
}

export function newDraft(subject: string, unit: string, you: Credit): Draft {
  return { key: `${unit}/new-${Date.now().toString(36)}`, subject, unit, id: '', title: '', intro: '', by: [], you, updated: Date.now(),
           sections: [{ uid: uid(), title: '', lessons: [] }] };
}

/** The course id a draft will have: its own, or one made from its title. */
export const draftId = (d: Draft) => d.id || slugify(d.title || 'my-course');

/** A lesson's id: its own once set, else one made from its title that no other lesson in the draft has. */
export function lessonId(d: Draft, l: EditLesson): string {
  if (l.id) return l.id;
  const taken = new Set(d.sections.flatMap((s) => s.lessons).filter((x) => x !== l).map((x) => x.id || slugify(x.title)));
  const base = slugify(l.title || l.type);
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  return id;
}

const clean = (c: Credit): Credit => ({ name: c.name.trim(), ...(c.github?.trim() ? { github: c.github.trim().replace(/^@/, '') } : {}) });

/** The draft as a course file: each lesson with only its own type's fields. The writer joins the course's makers,
    and is the writer of any lesson they wrote (or took over from an AI draft) that doesn't name someone else. */
export function toFile(d: Draft): CourseFile {
  const you = d.you?.name?.trim() ? clean(d.you) : undefined;
  const by = d.by.map(clean);
  if (you && !by.some((c) => c.name.toLowerCase() === you.name.toLowerCase())) by.push(you);
  return {
    title: d.title.trim(),
    ...(d.intro.trim() ? { intro: d.intro.trim() } : {}),
    ...(d.from ? { from: d.from } : {}),
    ...(by.length ? { by } : {}),
    sections: d.sections.map((s) => ({ title: s.title.trim(), lessons: s.lessons.map((l): LessonFile => {
      const base = { id: lessonId(d, l), title: l.title.trim(), ...(l.points.length ? { points: [...l.points] } : {}), ...(l.minutes ? { minutes: l.minutes } : {}) };
      const source = l.source ?? 'student';
      const writer = l.by?.name?.trim() ? clean(l.by) : source === 'student' ? you : undefined;
      const written = { source, ...(writer ? { by: writer } : {}), ...(l.checked ? { checked: true } : {}) };
      switch (l.type) {
        case 'resource': return { ...base, type: 'resource', ...(l.resource ? { resource: l.resource } : l.link ? { link: { ...l.link } } : {}) };
        case 'article': return { ...base, type: 'article', text: l.text, ...written };
        case 'quiz': return { ...base, type: 'quiz', ...written, questions: l.questions.map((q) => ({ q: q.q, options: [...q.options], answer: q.answer, ...(q.why?.trim() ? { why: q.why } : {}) })) };
        case 'lab': return { ...base, type: 'lab', slug: l.slug, ...(l.tab.trim() ? { tab: l.tab.trim() } : {}), ...(l.text.trim() ? { text: l.text } : {}) };
        default: return { ...base, type: 'practice' };
      }
    }) })),
  };
}

/** What the builder page hands the builder: plain data, so the browser never loads the registry itself. */
export interface BuilderData {
  subject: string;
  units: { code: string; title: string; groups: { id: string; title: string; points: { id: string; short: string }[] }[] }[];
  resources: { id: string; title: string; type: string; creator: string; points: string[] }[];
  labs: { slug: string; title: string; units: string[] }[];
  courses: { unit: string; id: string; file: CourseFile }[];
}

/* ---- kept in this browser ---- */

const keyFor = (subject: string) => `course-drafts-${subject}`;
export const loadDrafts = (subject: string) => store.get<Record<string, Draft>>(keyFor(subject), {});
export function saveDraft(d: Draft) {
  const all = loadDrafts(d.subject);
  all[d.key] = { ...d, updated: Date.now() };
  store.set(keyFor(d.subject), all);
}
export function dropDraft(subject: string, key: string) {
  const all = loadDrafts(subject);
  delete all[key];
  store.set(keyFor(subject), all);
}

/* ---- draft files ---- */

const APP = 'edexcel-ial-arsenal';
export function draftFile(d: Draft): Blob {
  return new Blob([JSON.stringify({ app: APP, kind: 'course-draft', version: 1, savedAt: new Date().toISOString(), draft: d }, null, 1)], { type: 'application/json' });
}
/** A draft file's draft, or a reason it can't be opened. */
export function readDraftFile(text: string, subject: string): Draft | string {
  try {
    const x = JSON.parse(text);
    if (x?.app !== APP || x?.kind !== 'course-draft' || !x.draft?.sections) return "That isn't a course draft file from this site.";
    if (x.draft.subject !== subject) return `That draft is for ${x.draft.subject}, not this subject. Open it from its own subject's builder.`;
    return x.draft as Draft;
  } catch { return "That file couldn't be read."; }
}
