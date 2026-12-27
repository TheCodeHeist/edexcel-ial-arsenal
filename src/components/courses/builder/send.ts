/* What a draft sends for review (issue #11): an outline of the course where a lesson unchanged from the course it's
   based on is just its id, and only new and changed lessons go in whole (courseDraft.ts explains why). The course it's
   based on is the live course being changed, or, for someone's own version, the course it was copied from.

   A post has room for about 17,000 characters of outline. When the changes don't all fit, the first ones in course
   order go now and the rest wait in the draft: a changed lesson that waits is sent as its id (so the live version
   stays for now), and a new one that waits is left out. Once the first part is live, sending again sends the rest. */
import { OUTLINE_MAX } from '../../../lib/courseDraft';
import type { CourseFile, LessonFile } from '../../../lib/papers/courseRules';
import { toFile, type Draft } from './draft.svelte';

const WHO = new Set(['source', 'by', 'checked', 'issue']);
/** A lesson without who wrote it, as the bot compares them (content() in contribute.py). */
const content = (l: LessonFile) => Object.fromEntries(Object.entries(l).filter(([k]) => !WHO.has(k)).sort(([a], [b]) => a.localeCompare(b)));
const same = (a: LessonFile, b: LessonFile) => JSON.stringify(content(a)) === JSON.stringify(content(b));

export interface Outgoing {
  /** the outline, as it goes in the post */
  outline: string;
  /** new or changed lessons in the draft, and how many of them fit in this post */
  changes: number;
  sent: number;
  /** titles of live lessons the draft takes out */
  removed: string[];
  /** a change to the course that isn't a lesson: its title, intro, or its sections' titles or order */
  other: boolean;
}

export function outgoing(d: Draft, base?: CourseFile): Outgoing {
  const file = toFile(d);
  const was = new Map(base?.sections.flatMap((s) => s.lessons.map((l) => [l.id, l] as const)) ?? []);
  // every lesson as id (unchanged), 'wait' (a change not sent this time) or the lesson itself
  type Slot = { id: string; full: Record<string, unknown>; changed: boolean; send: boolean };
  const slots = file.sections.map((s) => s.lessons.map((l): Slot => {
    const old = was.get(l.id);
    return { id: l.id, full: content(l), changed: !old || !same(old, l), send: false };
  }));
  const build = () => JSON.stringify({
    title: file.title, ...(file.intro ? { intro: file.intro } : {}), ...(file.from ? { from: file.from } : {}),
    sections: file.sections.map((s, i) => ({
      title: s.title,
      lessons: slots[i].flatMap((x): (string | Record<string, unknown>)[] => (!x.changed ? [x.id] : x.send ? [x.full] : was.has(x.id) ? [x.id] : [])),
    })).filter((s) => s.lessons.length),
  }, null, 1);
  const changes = slots.flat().filter((x) => x.changed);
  let sent = 0;
  for (const x of changes) {
    x.send = true;
    if (build().length > OUTLINE_MAX && sent > 0) { x.send = false; break; }
    sent++;
  }
  const kept = new Set(file.sections.flatMap((s) => s.lessons.map((l) => l.id)));
  const removed = d.base ? [...was.values()].filter((l) => !kept.has(l.id)).map((l) => l.title) : [];
  const shape = (c: CourseFile) => JSON.stringify([c.title, c.intro ?? '', c.sections.map((s) => [s.title, s.lessons.map((l) => l.id)])]);
  return { outline: build(), changes: changes.length, sent, removed, other: !base || !d.base || shape(base) !== shape(file) };
}
