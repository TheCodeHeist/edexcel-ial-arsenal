/* Credit note's classes (design-system/ui/credit-note.md). card: Classic's quiet card above or below a list;
   line: the redesign's footer line, a hairline rule and small muted text at the end of the page. */
import { cardClass } from '../../ui/card/variants';

export type CreditVariant = 'card' | 'line';

export function creditClass({ variant = 'card', class: cls }: { variant?: CreditVariant; class?: string } = {}) {
  if (variant === 'line') return ['credit-note line', cls].filter(Boolean).join(' ');
  return cardClass({ class: ['credit-note', cls].filter(Boolean).join(' ') });
}
