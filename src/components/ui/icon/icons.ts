/* The site's shared icons (design-system/ui/icon.md): 24-unit line drawings, one path each, drawn in the text
   colour. An icon used in more than one place lives here, under a plain name; a one-off can stay inline. */
export const ICONS = {
  sparkle: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z',
  'chevron-left': 'M15 6l-6 6 6 6',
  'chevron-right': 'M9 6l6 6-6 6',
  'chevron-down': 'M6 9l6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  copy: 'M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  search: 'm21 21-4.3-4.3',
  undo: 'm8 5-5 5 5 5M3 10h11a5 5 0 0 1 0 10h-2',
  'fresh-tube': 'M4 3h9M5.5 3v14a3 3 0 0 0 6 0V3M5.5 12h6M17.5 6v8m-4-4h8',
  flask: 'M9 3h6m-5 0v5l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 15h9',
  notebook: 'M5 4h14v16H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 0v16m3-12h6m-6 4h6m-6 4h4',
  redo: 'm16 5 5 5-5 5M21 10H10a5 5 0 0 0 0 10h2',
} as const;

export type IconName = keyof typeof ICONS;
