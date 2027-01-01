/* The site's shared icons (design-system/ui/icon.md): 24-unit line drawings, one path each, drawn in the text
   colour. An icon used in more than one place lives here, under a plain name; a one-off can stay inline. */
export const ICONS = {
  sparkle: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z',
  'chevron-left': 'M15 6l-6 6 6 6',
  'chevron-right': 'M9 6l6 6-6 6',
  'chevron-down': 'M6 9l6 6 6-6',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5',
  grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  copy: 'M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  search: 'm21 21-4.3-4.3',
  undo: 'm8 5-5 5 5 5M3 10h11a5 5 0 0 1 0 10h-2',
  'fresh-tube': 'M4 3h9M5.5 3v14a3 3 0 0 0 6 0V3M5.5 12h6M17.5 6v8m-4-4h8',
  sliders: 'M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-6 1v4',
  'sliders-vertical': 'M6 4v8m0 4v4m6-16v3m0 4v9m6-16v10m0 4v2M4 12h4m2-5h4m2 7h4',
  'parts-grid': 'M4.5 3h4A1.5 1.5 0 0 1 10 4.5v4A1.5 1.5 0 0 1 8.5 10h-4A1.5 1.5 0 0 1 3 8.5v-4A1.5 1.5 0 0 1 4.5 3ZM15.5 3h4A1.5 1.5 0 0 1 21 4.5v4A1.5 1.5 0 0 1 19.5 10h-4A1.5 1.5 0 0 1 14 8.5v-4A1.5 1.5 0 0 1 15.5 3ZM4.5 14h4A1.5 1.5 0 0 1 10 15.5v4A1.5 1.5 0 0 1 8.5 21h-4A1.5 1.5 0 0 1 3 19.5v-4A1.5 1.5 0 0 1 4.5 14ZM15.5 14h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4a1.5 1.5 0 0 1 1.5-1.5Z',
  inspect: 'M16.5 10.5a6 6 0 1 1-12 0 6 6 0 1 1 12 0M15 15l5 5m-9.5-12v2.5m0 3h.01',
  flask: 'M9 3h6m-5 0v5l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 15h9',
  heading: 'M6 4v16M18 4v16M6 12h12',
  text: 'M4 6h16M4 10h16M4 14h16M4 18h10',
  table: 'M4 4h16v16H4ZM4 10h16M4 15h16M10 4v16',
  booklet: 'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z',
  notebook: 'M5 4h14v16H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 0v16m3-12h6m-6 4h6m-6 4h4',
  redo: 'm16 5 5 5-5 5M21 10H10a5 5 0 0 0 0 10h2',
  // a course's lesson types (src/lib/papers/courses.ts): a video, a quiz, past-paper practice, a whole paper
  play: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-2 6.5v7l6-3.5Z',
  quiz: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM9.1 9a3 3 0 0 1 5.8 1c0 2-2.9 2.6-2.9 4M12 17.5h.01',
  pencil: 'M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM8 3v4M16 3v4M3 10h18',
  // a whole past paper
  paper: 'M6 3h9l4 4v14H6ZM14 3v5h5M9 12h7M9 16h7',
} as const;

export type IconName = keyof typeof ICONS;
