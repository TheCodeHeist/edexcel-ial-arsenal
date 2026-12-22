/* Collapsible's classes (design-system/ui/collapsible.md), for a <details> that keeps its own markup and scoped
   styles. plain: a line of bold text with a chevron after it, the content under it; box: a bordered card whose
   header row opens it (the contribution guide, the resources gaps). Several with the same `name` attribute are an
   accordion: the browser keeps one of them open. */
export type CollapsibleVariant = 'plain' | 'box';

export function collapsibleClass({ variant = 'plain', class: cls }: { variant?: CollapsibleVariant; class?: string } = {}) {
  return ['ui-collapsible', variant === 'box' && 'box', cls].filter(Boolean).join(' ');
}
