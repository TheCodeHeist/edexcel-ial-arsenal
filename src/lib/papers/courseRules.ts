/* The rules a course must keep (issue #11), in one place: the build checks every course file with them
   (courses.ts), and the course builder checks a draft with them as it's written, so a writer sees a problem before
   sending instead of after. Plain data in, a list of problems out, in words a student understands; nothing here
   reads files, so it runs in the browser too. The types of a course file live here for the same reason. */
import type { Credit } from '../contribute';

export type Source = 'ai' | 'student' | 'maintainer';
export type Written = { source: Source; by?: Credit; checked?: boolean; issue?: number };
export type QuizQuestion = { q: string; options: string[]; answer: number; why?: string };
/** A video or notes link written into a draft, before it's a resource: the bot makes it one when the course is approved. */
export type NewLink = { url: string; title: string; creator: string; kind: 'video' | 'lecture' | 'notes' | 'examples' | 'interactive' | 'other' };

/* Everything in a course has a place in one tree, in order (owner, 2026-12-28): course → sections → lessons →
   blocks. A lesson is a list of blocks, and its headings nest what follows them, the way an outline does: a level-3
   heading sits under the level-2 heading before it, and every block under the heading before it. The tree is kept
   flat in the file (blocks in order, each heading with its level), so a heading can never lose its children and the
   file reads top to bottom like the page. */
export type Block =
  | { type: 'heading'; text: string; level: 2 | 3 }
  | { type: 'text'; text: string }
  /** the first row is the heading row; cells are one line each, maths allowed */
  | { type: 'table'; rows: string[][] }
  | { type: 'resource'; resource?: string; link?: NewLink }
  | { type: 'quiz'; questions: QuizQuestion[] }
  | { type: 'lab'; slug: string; tab?: string }
  /** real past-paper questions on these spec points, and a mock of just them */
  | { type: 'practice'; points: string[] }
  /** one of the unit's past papers, whole: each question with the videos that work it through (walkthroughs.json) */
  | { type: 'paper'; paper: string };
export type BlockType = Block['type'];
/** Blocks someone wrote for the course, so the lesson says who wrote it. Videos, labs, practice and past papers are made by others. */
export const WRITTEN_BLOCKS: BlockType[] = ['heading', 'text', 'table', 'quiz'];

export type LessonFile = { id: string; title: string; points?: string[]; minutes?: number; blocks: Block[] } & Partial<Written>;
export interface CourseFile {
  $comment?: string;
  title: string;
  intro?: string;
  from?: string;
  by?: Credit[];
  sections: { title: string; lessons: LessonFile[] }[];
}

/** What a lesson is, for its icon and label: the one kind of video, lab or practice in it (words around it don't
    change that), a quiz when it's only questions (and headings), or else a written lesson. */
export type LessonKind = 'resource' | 'article' | 'quiz' | 'lab' | 'practice' | 'paper';
export function lessonKind(blocks: Block[]): LessonKind {
  const types = new Set(blocks.map((b) => b.type));
  const main = [...types].filter((t) => !WRITTEN_BLOCKS.includes(t));
  if (main.length === 1) return main[0] as LessonKind;
  return !main.length && types.has('quiz') && !types.has('text') && !types.has('table') ? 'quiz' : 'article';
}

export interface RuleContext {
  unit: string;
  /** the course's own id (its file name) */
  id: string;
  /** the unit's spec point ids */
  points: Set<string>;
  /** resource ids in the subject's resources.json */
  resources: Set<string>;
  /** lab slugs */
  labs: Set<string>;
  /** the unit's past-paper ids */
  papers: Set<string>;
  /** the other courses of the same unit */
  siblings: Set<string>;
  /** a draft may hold new links (they become resources when it's approved); a course file may not */
  draft?: boolean;
}

export const SOURCES: Source[] = ['ai', 'student', 'maintainer'];
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** 'Laws of indices: part 2' → 'laws-of-indices-part-2' */
export function slugify(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'lesson';
}

function linkProblem(l: NewLink): string | undefined {
  let ok = false;
  try { const u = new URL(l.url); ok = ['http:', 'https:'].includes(u.protocol) && u.hostname.includes('.'); } catch { /* not a link */ }
  if (!ok) return 'the link must be a full web address (https://…)';
  if (!l.title?.trim()) return 'give the video or notes a title';
  if (!l.creator?.trim()) return 'say who made the video or notes, so they get the credit';
  return undefined;
}

/** Every problem with a course, as `where: what` lines. Empty when it keeps every rule. */
export function courseProblems(file: CourseFile, c: RuleContext): string[] {
  const out: string[] = [];
  const say = (where: string, what: string) => out.push(`${where}: ${what}`);
  if (!SLUG.test(c.id)) say('Course', 'its id is lower-case words joined by hyphens');
  if (!file.title?.trim()) say('Course', 'give it a title');
  if (file.from !== undefined && (file.from === c.id || !c.siblings.has(file.from))) say('Course', `it says it's based on "${file.from}", but ${c.unit} has no other course called that`);
  if (!Array.isArray(file.sections) || !file.sections.length) { say('Course', 'add at least one section'); return out; }
  const ids = new Set<string>();
  file.sections.forEach((sec, si) => {
    const sw = `Section ${si + 1}${sec.title?.trim() ? ` (${sec.title.trim()})` : ''}`;
    if (!sec.title?.trim()) say(sw, 'give it a title');
    if (!Array.isArray(sec.lessons) || !sec.lessons.length) { say(sw, 'add at least one lesson'); return; }
    for (const l of sec.lessons) {
      const at = `Lesson "${l.title?.trim() || l.id || '(untitled)'}"`;
      if (!SLUG.test(l.id ?? '')) say(at, 'its id is lower-case words joined by hyphens');
      else if (ids.has(l.id)) say(at, 'another lesson in this course has the same id');
      ids.add(l.id);
      if (!l.title?.trim()) say(at, 'give it a title');
      for (const p of l.points ?? []) if (!c.points.has(p)) say(at, `${p} is not a ${c.unit} spec point`);
      if (l.minutes !== undefined && !(l.minutes > 0 && l.minutes < 600)) say(at, 'minutes must be a number above 0');
      const blocks = Array.isArray(l.blocks) ? l.blocks : [];
      if (!blocks.length) { say(at, 'add something to it: words, a video, a quiz…'); continue; }
      // read as plain values: what a lesson holds decides whether it must say who wrote it
      const { source, by } = l as { source?: string; by?: Credit };
      if (source !== undefined || blocks.some((b) => WRITTEN_BLOCKS.includes(b.type))) {
        // a student who asked not to be credited has no name here: the page then says "Written by a student"
        if (!SOURCES.includes(source as Source)) say(at, 'say who wrote it (source: student, maintainer or ai)');
        else if (by !== undefined && !by?.name?.trim()) say(at, "the writer's credit has no name");
      }
      let level = 1;
      blocks.forEach((b, bi) => {
        const bw = `${at}, block ${bi + 1}`;
        switch (b.type) {
          case 'heading':
            if (!b.text?.trim()) say(bw, 'the heading is empty');
            if (b.level !== 2 && b.level !== 3) say(bw, 'a heading is level 2 or 3');
            else if (b.level > level + 1) say(bw, 'a small heading needs a big one above it');
            else level = b.level;
            break;
          case 'text':
            if (!b.text?.trim()) say(bw, 'the text is empty');
            else if (/^\s{0,3}#{1,6}\s/m.test(b.text)) say(bw, 'put headings in their own heading block, so they show in the outline');
            break;
          case 'table': {
            const rows = Array.isArray(b.rows) ? b.rows : [];
            if (rows.length < 2) say(bw, 'a table needs a heading row and at least one more');
            else if (!rows[0].length || rows[0].length > 8) say(bw, 'a table has 1 to 8 columns');
            else if (rows.some((r) => !Array.isArray(r) || r.length !== rows[0].length)) say(bw, 'every row needs the same number of cells');
            else if (rows.flat().every((c) => !c?.trim())) say(bw, 'the table is empty');
            break;
          }
          case 'resource':
            if (b.resource !== undefined) { if (!c.resources.has(b.resource)) say(bw, `there's no resource called ${b.resource}`); }
            else if (b.link && c.draft) { const p = linkProblem(b.link); if (p) say(bw, p); }
            else say(bw, c.draft ? 'pick a video or notes, or paste a link' : 'it needs a resource');
            break;
          case 'lab': if (!c.labs.has(b.slug)) say(bw, 'pick a lab'); break;
          case 'practice':
            if (!b.points?.length) say(bw, 'pick the spec points to practise');
            for (const p of b.points ?? []) if (!c.points.has(p)) say(bw, `${p} is not a ${c.unit} spec point`);
            break;
          case 'paper': if (!c.papers.has(b.paper)) say(bw, `pick one of the ${c.unit} past papers`); break;
          case 'quiz':
            if (!b.questions?.length) { say(bw, 'add at least one question'); break; }
            b.questions.forEach((x, i) => {
              const qa = `${bw}, question ${i + 1}`;
              if (!x.q?.trim()) say(qa, 'write the question');
              if (!Array.isArray(x.options) || x.options.length < 2 || x.options.length > 5) say(qa, 'give 2 to 5 options');
              else if (x.options.some((o) => !o?.trim())) say(qa, 'an option is empty');
              else if (new Set(x.options.map((o) => o.trim().toLowerCase())).size < x.options.length) say(qa, 'two options are the same');
              if (!Number.isInteger(x.answer) || x.answer < 0 || x.answer >= (x.options?.length ?? 0)) say(qa, 'mark which option is right');
            });
            break;
          default: say(bw, 'its type must be heading, text, table, resource, quiz, lab, practice or paper');
        }
      });
    }
  });
  return out;
}
