/* What each lesson type is called in the course builder, and one line on what it's for. The course pages have their
   own words (courses.ts), but that file reads the registry, which the builder doesn't load in the browser. */
import type { LessonType } from './draft.svelte';

export const TYPE_WORDS: Record<LessonType, { label: string; icon: 'play' | 'notebook' | 'quiz' | 'flask' | 'pencil'; hint: string }> = {
  resource: { label: 'Video or notes', icon: 'play', hint: "Someone else's video or notes, credited to them. Pick one the site already has, or paste a link." },
  article: { label: 'Lesson', icon: 'notebook', hint: 'Your own explanation, in your own words. Keep it short: one idea, then an example.' },
  quiz: { label: 'Quiz', icon: 'quiz', hint: 'A few quick questions to check the idea stuck. Give a reason for each answer if you can.' },
  lab: { label: 'Lab', icon: 'flask', hint: "One of the site's labs, to try the idea out." },
  practice: { label: 'Practice', icon: 'pencil', hint: 'Real past-paper questions on the spec points you pick, plus a mock made only of them.' },
};
