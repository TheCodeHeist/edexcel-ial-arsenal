/* What each kind of block and lesson is called in the course builder, and one line on what it's for. The course pages
   have their own words (courses.ts), but that file reads the registry, which the builder doesn't load in the browser. */
import type { BlockType, LessonKind } from '../../../lib/papers/courseRules';

type IconName = 'play' | 'notebook' | 'quiz' | 'flask' | 'pencil' | 'paper' | 'heading' | 'text' | 'table';

export const BLOCK_WORDS: Record<BlockType, { label: string; icon: IconName; hint: string }> = {
  heading: { label: 'Heading', icon: 'heading', hint: 'Starts a part of the lesson. Everything after it, up to the next heading, sits under it.' },
  text: { label: 'Text', icon: 'text', hint: 'Your own explanation, in your own words. Maths goes between dollar signs.' },
  table: { label: 'Table', icon: 'table', hint: 'The first row is the heading row. Each cell is one line, and can hold maths.' },
  resource: { label: 'Video or notes', icon: 'play', hint: "Someone else's video or notes, credited to them. Pick one the site already has, or paste a link." },
  quiz: { label: 'Quiz', icon: 'quiz', hint: 'A few quick questions to check the idea stuck. Give a reason for each answer if you can.' },
  lab: { label: 'Lab', icon: 'flask', hint: "One of the site's labs, to try the idea out." },
  practice: { label: 'Practice', icon: 'pencil', hint: 'Real past-paper questions on the spec points you pick, plus a mock made only of them.' },
  paper: { label: 'Past paper', icon: 'paper', hint: 'A whole past paper to sit, then each question with the videos that work it through.' },
};

/** A lesson is called what it mostly is (lessonKind() in courseRules.ts). */
export const LESSON_WORDS: Record<LessonKind, { label: string; icon: IconName }> = {
  article: { label: 'Lesson', icon: 'notebook' },
  resource: { label: 'Video', icon: 'play' },
  quiz: { label: 'Quiz', icon: 'quiz' },
  lab: { label: 'Lab', icon: 'flask' },
  practice: { label: 'Practice', icon: 'pencil' },
  paper: { label: 'Past paper', icon: 'paper' },
};
