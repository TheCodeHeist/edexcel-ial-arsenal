/* A course being written in the course builder (issue #11), and where it's kept.

   There are no accounts or server, so a draft is kept three ways (docs/decisions.md): in this browser as it's typed
   (arsenal-course-drafts-<subject>, so the Settings backup file carries it too), in a draft file the writer saves
   and opens on another device, and, once sent and approved, as the live course itself.

   A lesson is a list of blocks (courseRules.ts). While it's being written each block is one flat record holding every
   field any block can have, so the editor can bind to them all; toFile() turns the draft into a clean course file,
   keeping only each block's own fields. That is what the rules check and what will be sent. */
import { store } from '../../../lib/util';
import { slugify, WRITTEN_BLOCKS, type Block, type BlockType, type CourseFile, type LessonFile, type NewLink, type QuizQuestion, type Source } from '../../../lib/papers/courseRules';
import type { Credit } from '../../../lib/contribute';

export type { BlockType };
export interface EditBlock {
  /** this block's place in the editor, stable while it's open */
  uid: string;
  type: BlockType;
  /** a heading's, or a text block's, words */
  text: string;
  level: 2 | 3;
  rows: string[][];
  resource?: string;
  link?: NewLink;
  questions: QuizQuestion[];
  slug: string;
  tab: string;
  /** a practice block's spec points */
  points: string[];
  /** a paper block's past paper */
  paper: string;
}
export interface EditLesson {
  /** this lesson's place in the editor, stable while it's open */
  uid: string;
  id: string;
  /** the id was in the live course, so it can't change (students' progress is kept by it) */
  locked: boolean;
  title: string;
  points: string[];
  minutes?: number;
  source?: Source;
  by?: Credit;
  checked?: boolean;
  blocks: EditBlock[];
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

export function blankBlock(type: BlockType): EditBlock {
  return { uid: uid(), type, text: '', level: 2, rows: type === 'table' ? [['', ''], ['', '']] : [], questions: type === 'quiz' ? [blankQuestion()] : [],
           slug: '', tab: '', points: [], paper: '' };
}
export const blankQuestion = (): QuizQuestion => ({ q: '', options: ['', ''], answer: -1, why: '' });
/** A new lesson, starting with one block. Who wrote it is filled in from the writer's name when the file is made
    (toFile), so a name typed later still counts. */
export function blankLesson(first: BlockType = 'text', title = ''): EditLesson {
  return { uid: uid(), id: '', locked: false, title, points: [], blocks: [blankBlock(first)] };
}
export const editBlock = (b: Block): EditBlock => {
  const x = b as Partial<Record<string, unknown>>;
  return { ...blankBlock(b.type), questions: [], rows: [],
           ...(b.type === 'heading' ? { text: b.text, level: b.level } : {}),
           ...(b.type === 'text' ? { text: b.text } : {}),
           ...(b.type === 'table' ? { rows: b.rows.map((r) => [...r]) } : {}),
           ...(b.type === 'resource' ? { resource: b.resource, link: b.link && { ...b.link } } : {}),
           ...(b.type === 'quiz' ? { questions: b.questions.map((q) => ({ ...q, options: [...q.options], why: q.why ?? '' })) } : {}),
           ...(b.type === 'lab' ? { slug: b.slug, tab: (x.tab as string) ?? '' } : {}),
           ...(b.type === 'practice' ? { points: [...b.points] } : {}),
           ...(b.type === 'paper' ? { paper: b.paper } : {}) };
};

/** A lesson saved before lessons were made of blocks (one type each), as blocks. Drafts kept in a browser or a file
    from then still open. */
function upgrade(l: EditLesson & { type?: string; text?: string; questions?: QuizQuestion[]; resource?: string; link?: NewLink; slug?: string; tab?: string }): EditLesson {
  if (Array.isArray(l.blocks)) return l;
  const b = blankBlock('text');
  const blocks: EditBlock[] =
    l.type === 'resource' ? [{ ...b, type: 'resource', resource: l.resource, link: l.link }]
    : l.type === 'quiz' ? [{ ...b, type: 'quiz', questions: l.questions ?? [] }]
    : l.type === 'lab' ? [{ ...b, type: 'lab', slug: l.slug ?? '', tab: l.tab ?? '' }, ...(l.text?.trim() ? [{ ...blankBlock('text'), text: l.text }] : [])]
    : l.type === 'practice' ? [{ ...b, type: 'practice', points: [...(l.points ?? [])] }]
    : [{ ...b, text: l.text ?? '' }];
  const { type: _t, text: _x, questions: _q, resource: _r, link: _l, slug: _s, tab: _b, ...rest } = l;
  return { ...rest, blocks };
}
const upgradeDraft = (d: Draft): Draft => ({ ...d, sections: d.sections.map((s) => ({ ...s, lessons: s.lessons.map(upgrade) })) });

/** A live course file, opened to suggest changes to it, or copied to start someone's own version of it. A copy is a
    new course: new key, no id yet (it comes from the title), no makers but the writer, and "based on" the original. */
export function fromFile(subject: string, unit: string, id: string, file: CourseFile, you: Credit, copy = false): Draft {
  return {
    key: copy ? `${unit}/new-${Date.now().toString(36)}` : `${unit}/${id}`, subject, unit, base: copy ? undefined : id, id: copy ? '' : id,
    title: copy ? `${file.title} (my version)` : file.title, intro: file.intro ?? '', from: copy ? id : file.from,
    by: copy ? [] : [...(file.by ?? [])], you, updated: Date.now(),
    sections: file.sections.map((s) => ({ uid: uid(), title: s.title, lessons: s.lessons.map((l): EditLesson => ({
      uid: uid(), id: l.id, locked: !copy, title: l.title, points: [...(l.points ?? [])], minutes: l.minutes,
      source: l.source, by: l.by, checked: l.checked, blocks: l.blocks.map(editBlock),
    })) })),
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
  const base = slugify(l.title || 'lesson');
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
      const written = l.blocks.some((b) => WRITTEN_BLOCKS.includes(b.type));
      const source = l.source ?? 'student';
      const writer = l.by?.name?.trim() ? clean(l.by) : source === 'student' ? you : undefined;
      return {
        id: lessonId(d, l), title: l.title.trim(), ...(l.points.length ? { points: [...l.points] } : {}), ...(l.minutes ? { minutes: l.minutes } : {}),
        ...(written || (l.source && l.source !== 'student') ? { source, ...(writer ? { by: writer } : {}), ...(l.checked ? { checked: true } : {}) } : {}),
        blocks: l.blocks.map(fileBlock),
      };
    }) })),
  };
}

/** One block as it goes in the course file: only its own fields. */
export function fileBlock(b: EditBlock): Block {
  switch (b.type) {
    case 'heading': return { type: 'heading', level: b.level, text: b.text.trim() };
    case 'text': return { type: 'text', text: b.text };
    case 'table': return { type: 'table', rows: b.rows.map((r) => r.map((c) => c.trim())) };
    case 'resource': return { type: 'resource', ...(b.resource ? { resource: b.resource } : b.link ? { link: { ...b.link } } : {}) };
    case 'quiz': return { type: 'quiz', questions: b.questions.map((q) => ({ q: q.q, options: [...q.options], answer: q.answer, ...(q.why?.trim() ? { why: q.why } : {}) })) };
    case 'lab': return { type: 'lab', slug: b.slug, ...(b.tab.trim() ? { tab: b.tab.trim() } : {}) };
    case 'practice': return { type: 'practice', points: [...b.points] };
    case 'paper': return { type: 'paper', paper: b.paper };
  }
}

/** What the builder page hands the builder: plain data, so the browser never loads the registry itself. */
export interface BuilderData {
  subject: string;
  units: { code: string; title: string; groups: { id: string; title: string; points: { id: string; short: string }[] }[] }[];
  resources: { id: string; title: string; type: string; creator: string; points: string[] }[];
  labs: { slug: string; title: string; units: string[] }[];
  /** past papers, newest first: how many questions each has, how many of them have a video of their own, and how
      many videos work through the whole paper */
  papers: { id: string; unit: string; name: string; questions: number; videos: number; whole: number }[];
  courses: { unit: string; id: string; file: CourseFile }[];
}

/* ---- kept in this browser ---- */

const keyFor = (subject: string) => `course-drafts-${subject}`;
export const loadDrafts = (subject: string) =>
  Object.fromEntries(Object.entries(store.get<Record<string, Draft>>(keyFor(subject), {})).map(([k, d]) => [k, upgradeDraft(d)]));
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
    return upgradeDraft(x.draft as Draft);
  } catch { return "That file couldn't be read."; }
}
