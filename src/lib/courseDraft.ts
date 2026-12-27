/* A revision course sent for review (issue #11), as a post the bot reads. The course builder writes it, and the
   gateway runs this same code on what it's sent, like every other kind (suggestionDraft.ts).

   A course can be long and a post can't (pipeline/contribute.py reads at most 20,000 characters), so a post carries
   an outline instead of the whole file: the course's title, intro and sections, where each lesson is either its id
   (unchanged from the course it's based on) or the whole lesson (new or changed). The bot rebuilds the course from
   it, keeping unchanged lessons exactly as they are, with their own writers' credit. Who wrote a lesson is never
   taken from the post: the bot sets it from the Credit answer.

   pipeline/contribute.py stays the authority: these checks only catch what the writer can fix before sending. */
import type { ContributionDraft } from './contribute.ts';

export const COURSE_CHANGES = ['A new course', 'Changes to this course'] as const;
/** How long the outline may be in a post, leaving room for the rest under contribute.py's 20,000. */
export const OUTLINE_MAX = 17_000;

const problem = (message: string, field?: string) => Object.assign(Error(message), { field });
const CREDITS = ["Don't credit me", 'The name below', 'My GitHub username'];

export function makeCourseDraft(input: Record<string, string>): ContributionDraft {
  const line = (key: string, max: number, min = 0) => {
    const value = (input[key] ?? '').replace(/\s+/gu, ' ').trim();
    if (value.length < min) throw problem(value.length ? `Say a little more: at least ${min} characters.` : 'This is empty.', key);
    if (value.length > max) throw problem(`Keep this under ${max.toLocaleString('en-GB')} characters.`, key);
    return value;
  };
  const subject = line('subject', 20, 1), unit = line('unit', 8, 1).toUpperCase(), course = line('course', 60, 1), change = line('change', 40, 1);
  if (!['Physics', 'Chemistry', 'Biology', 'Maths'].includes(subject)) throw problem('Choose a subject.', 'subject');
  if (!/^W[A-Z]{2}\d{2}$/.test(unit)) throw problem('Choose a unit.', 'unit');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(course)) throw problem("The course's id is lower-case words joined by hyphens.", 'course');
  if (!(COURSE_CHANGES as readonly string[]).includes(change)) throw problem('Say whether this is a new course or changes to one.', 'change');
  const editing = change === COURSE_CHANGES[1];
  const details = line('details', 1500, editing ? 10 : 0);

  const outline = (input.outline ?? '').trim();
  if (outline.length > OUTLINE_MAX) throw problem('This is too long to send in one go. Send part of it now, and the rest once that part is live.', 'outline');
  let title: string;
  try {
    const x = JSON.parse(outline);
    if (typeof x?.title !== 'string' || !Array.isArray(x.sections) || !x.sections.length) throw Error();
    title = x.title.replace(/\s+/gu, ' ').trim().slice(0, 100);
  } catch { throw problem("The course couldn't be read. Reload the builder and try again.", 'outline'); }
  if (!title) throw problem('Give the course a title.', 'outline');

  const credit = line('credit', 40, 1);
  if (!CREDITS.includes(credit)) throw problem('Choose a credit option.', 'credit');
  const name = credit === 'The name below' ? line('name', 40, 1) : '';
  if (input.checks !== 'yes') throw problem('Confirm the check.', 'checks');

  return {
    title: `${editing ? 'Course changes' : 'New course'}: ${title} (${unit})`,
    fields: [
      ['Subject', subject], ['Unit', unit], ['Course', course], ['Change', change],
      ['Course file', '```json\n' + outline + '\n```'],
      ['Tell us more', details],
      ['Checks', '- [x] I wrote this myself. Videos and notes in it are linked to the people who made them, not copied.'],
      ['Credit', credit], ['Name to show', name],
    ],
  };
}
