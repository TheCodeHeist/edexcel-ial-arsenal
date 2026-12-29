/* A student's progress through the revision courses: which lessons they have finished, per subject, saved in the
   browser as arsenal-course-<subject> (so the backup file in Settings carries it to another device). It is kept by
   lesson key ('<unit>/<lesson id>'), and a lesson's id never changes once published, so a course that is edited or
   reordered keeps every finished lesson.

   One shared state per page: every control and meter on the page is its own small island, and they all read this
   module, so finishing a lesson moves the contents list and the meters at once. Another tab's ticks arrive through the
   storage event. */
import { currentHref } from '../../lib/oldAddress';
import { store } from '../../lib/util';

type Saved = { done?: Record<string, boolean> };
const saved = (subject: string) => ({ ...(store.get<Saved>(`course-${subject}`, {}).done ?? {}) });

/* One reactive record per subject, made the first time a tick or meter asks. A plain map holds them, because a
   meter asks from inside a $derived, where writing to existing state isn't allowed; making a new one is. */
class Ticks { done = $state<Record<string, boolean>>({}); constructor(subject: string) { this.done = saved(subject); } }
const ticks: Record<string, Ticks> = {};
let listening = false;

function load(subject: string) {
  ticks[subject] ??= new Ticks(subject);
  if (!listening && typeof window !== 'undefined') {
    listening = true;
    addEventListener('storage', (e) => {
      const m = e.key && /^arsenal-course-(.+)$/.exec(e.key);
      if (m && ticks[m[1]]) ticks[m[1]].done = saved(m[1]);
    });
  }
  return ticks[subject].done;
}

export const isDone = (subject: string, id: string) => !!load(subject)[id];

export function setDone(subject: string, id: string, on: boolean) {
  const t = load(subject);
  if (on) t[id] = true; else delete t[id];
  store.set(`course-${subject}`, { done: $state.snapshot(t) });
}

export const doneOf = (subject: string, ids: string[]) => { const t = load(subject); return ids.filter((id) => t[id]).length; };

/* The courses a student has open, for the "Continue" cards on the subject and course pages (ContinueCourses.svelte):
   every lesson page records itself as its course's place to come back to, so the cards need nothing from the build.
   Kept for every subject together, newest first, as arsenal-course-recent. A course's progress is counted from the
   ticks, by its key prefix ('<unit>/<course>/'). */
export interface RecentCourse {
  subject: string;
  /** '<unit>/<course>/': the start of every lesson key in the course */
  prefix: string;
  title: string;
  href: string;
  lesson: { title: string; href: string };
  total: number;
  at: number;
}
const RECENT = 'course-recent';
const MAX_RECENT = 12;

export function visit(c: Omit<RecentCourse, 'at'>) {
  const list = store.get<RecentCourse[]>(RECENT, []).filter((x) => x.prefix !== c.prefix || x.subject !== c.subject);
  store.set(RECENT, [{ ...c, at: Date.now() }, ...list].slice(0, MAX_RECENT));
}

export const readRecent = (subject?: string) =>
  store.get<RecentCourse[]>(RECENT, []).filter((x) => !subject || x.subject === subject)
    .map((x) => ({ ...x, href: currentHref(x.href), lesson: { ...x.lesson, href: currentHref(x.lesson.href) } }));

/** How many of a course's lessons are ticked, from its key prefix. */
export const doneIn = (subject: string, prefix: string) => Object.keys(load(subject)).filter((k) => k.startsWith(prefix)).length;
