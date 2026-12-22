/* Alert's classes (design-system/ui/alert.md), for an element that keeps its own markup and attributes (hidden,
   data-*, role). box: a tinted note with an icon (a note on a question, a warning about a paper); inline: one line
   of tinted text under the thing it is about (a field's error, "Couldn't load"). Tones: warn (amber), bad (red),
   info (accent), good (green). */
export type AlertTone = 'warn' | 'bad' | 'info' | 'good';
export type AlertVariant = 'box' | 'inline';

export function alertClass({ tone = 'warn', variant = 'box', class: cls }: { tone?: AlertTone; variant?: AlertVariant; class?: string } = {}) {
  return ['ui-notice', `tone-${tone}`, variant === 'inline' && 'inline', cls].filter(Boolean).join(' ');
}
