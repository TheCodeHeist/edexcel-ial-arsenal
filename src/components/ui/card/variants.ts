/* The classes behind every card (design-system/ui/card.md). <Card> (Svelte and Astro) uses this, and so does an
   element that has to stay in its own file to keep that file's scoped styles or directives:
   `<li class={cardClass({ class: 'qcard' })}>`. A feature never writes the class names by hand; the build
   (scripts/ui-check.mjs) fails on a new `class="panel"`, `class="glass"` or one of the old card classes.

   surface is the page's card: `.panel`, the Liquid Glass surface on Classic and the flat one on the redesign
   (base.css, flat.css; the same look as the search box and the tabs, and the labs' panels). The name stays, so the
   labs look the same. inset is a card inside a surface, a dialog or a popover: solid, a hairline and smaller corners,
   so glass never sits on glass. */
export type CardVariant = 'surface' | 'inset';

export function cardClass({ variant = 'surface', link = false, class: cls = '' }:
  { variant?: CardVariant; link?: boolean; class?: string | null } = {}) {
  return [variant === 'inset' ? 'ui-card' : 'panel', link && 'link', cls ?? ''].filter(Boolean).join(' ');
}
