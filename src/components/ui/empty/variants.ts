/* Empty's classes (design-system/ui/empty.md), for an element that keeps its own markup. card: a whole view with
   nothing to show yet (a unit with no papers, a search with no results), a dashed card with a heading and a line;
   line: one quiet line inside a list or panel ("No matching constants."). */
import { cardClass } from '../card/variants';

export type EmptyVariant = 'card' | 'line';

export function emptyClass({ variant = 'card', class: cls }: { variant?: EmptyVariant; class?: string } = {}) {
  if (variant === 'line') return ['ui-empty line', cls].filter(Boolean).join(' ');
  return cardClass({ class: ['ui-empty', cls].filter(Boolean).join(' ') });
}
