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
type Base = { id: string; title: string; points?: string[]; minutes?: number };
export type LessonFile = Base & (
  | { type: 'resource'; resource?: string; link?: NewLink }
  | ({ type: 'article'; text: string } & Written)
  | ({ type: 'quiz'; questions: QuizQuestion[] } & Written)
  | { type: 'lab'; slug: string; tab?: string; text?: string }
  | { type: 'practice' });
export interface CourseFile {
  $comment?: string;
  title: string;
  intro?: string;
  from?: string;
  by?: Credit[];
  sections: { title: string; lessons: LessonFile[] }[];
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
      // read as plain values: a lesson's type decides whether it must say who wrote it
      const kind: string = l.type;
      const { source, by } = l as { source?: string; by?: Credit };
      if (source !== undefined || kind === 'article' || kind === 'quiz') {
        // a student who asked not to be credited has no name here: the page then says "Written by a student"
        if (!SOURCES.includes(source as Source)) say(at, 'say who wrote it (source: student, maintainer or ai)');
        else if (by !== undefined && !by?.name?.trim()) say(at, "the writer's credit has no name");
      }
      switch (l.type) {
        case 'resource':
          if (l.resource !== undefined) { if (!c.resources.has(l.resource)) say(at, `there's no resource called ${l.resource}`); }
          else if (l.link && c.draft) { const p = linkProblem(l.link); if (p) say(at, p); }
          else say(at, c.draft ? 'pick a video or notes, or paste a link' : 'it needs a resource');
          break;
        case 'article': if (!l.text?.trim()) say(at, 'the lesson has no words yet'); break;
        case 'lab': if (!c.labs.has(l.slug)) say(at, 'pick a lab'); break;
        case 'practice': if (!l.points?.length) say(at, 'pick the spec points to practise'); break;
        case 'quiz':
          if (!l.questions?.length) { say(at, 'add at least one question'); break; }
          l.questions.forEach((x, i) => {
            const qa = `${at}, question ${i + 1}`;
            if (!x.q?.trim()) say(qa, 'write the question');
            if (!Array.isArray(x.options) || x.options.length < 2 || x.options.length > 5) say(qa, 'give 2 to 5 options');
            else if (x.options.some((o) => !o?.trim())) say(qa, 'an option is empty');
            else if (new Set(x.options.map((o) => o.trim().toLowerCase())).size < x.options.length) say(qa, 'two options are the same');
            if (!Number.isInteger(x.answer) || x.answer < 0 || x.answer >= (x.options?.length ?? 0)) say(qa, 'mark which option is right');
          });
          break;
        default: say(at, 'its type must be resource, article, quiz, lab or practice');
      }
    }
  });
  return out;
}
