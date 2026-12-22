/* The classes behind every button (design-system/ui/button.md). <Button> (Svelte and Astro) uses this, and so does
   anything that has to make a button-looking element itself: a plain-TS card (handoff.ts), or another primitive's
   trigger (<Popover.Trigger class={buttonClass({ … })}>). A feature never writes the class names by hand; the build
   (scripts/ui-check.mjs) fails on a new `class="btn …"`.

   The class names are the old ones (btn, primary, big, sm, danger-btn), so the labs, which still write them, look the
   same while they wait to move over. */
export type ButtonVariant = 'default' | 'primary' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT: Record<ButtonVariant, string> = { default: '', primary: 'primary', danger: 'danger-btn' };
const SIZE: Record<ButtonSize, string> = { sm: 'sm', md: '', lg: 'big' };

export function buttonClass({ variant = 'default', size = 'md', class: cls = '' }: { variant?: ButtonVariant; size?: ButtonSize; class?: string | null } = {}) {
  return ['btn', VARIANT[variant], SIZE[size], cls ?? ''].filter(Boolean).join(' ');
}
