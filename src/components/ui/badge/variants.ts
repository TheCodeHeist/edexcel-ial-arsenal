/* The classes behind every badge (design-system/ui/badge.md). <Badge> (Svelte and Astro) uses this, and so does
   anything that has to make a badge-looking element itself. A feature never writes `class="chip"` by hand; the build
   (scripts/ui-check.mjs) fails on a new one.

   The class name is the old one (chip), so the labs, which still write it on their own buttons, look the same while
   they wait to move over. */
export type BadgeTone = 'neutral' | 'accent' | 'good' | 'warn' | 'bad' | 'hue';
export type BadgeVariant = 'soft' | 'outline' | 'count';
export type BadgeSize = 'md' | 'lg';

export function badgeClass({ tone = 'neutral', variant = 'soft', size = 'md', link = false, class: cls = '' }:
  { tone?: BadgeTone; variant?: BadgeVariant; size?: BadgeSize; link?: boolean; class?: string | null } = {}) {
  return ['chip', tone !== 'neutral' && `tone tone-${tone}`, variant !== 'soft' && variant, size === 'lg' && 'lg', link && 'link', cls ?? '']
    .filter(Boolean).join(' ');
}
