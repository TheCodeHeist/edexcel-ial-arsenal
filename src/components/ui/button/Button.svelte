<script lang="ts">
  /* Button (design-system/ui/button.md): the site's one button, in three looks (default, primary, danger) and three
     sizes. With `href` it is a link that looks like a button, for going somewhere; without, a <button type="button">.
     Everything else (onclick, disabled, title, aria-*, data-*) passes straight through. `bind:ref` gives the element. */
  import type { Snippet } from 'svelte';
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
  import { buttonClass, type ButtonSize, type ButtonVariant } from './variants';

  type Common = {
    /** default: the quiet bordered pill; primary: the one main action in a place; danger: deletes or clears */
    variant?: ButtonVariant;
    /** sm in tight rows (Kernel's cards), md by default, lg for a page's main call to action */
    size?: ButtonSize;
    class?: string;
    children?: Snippet;
    ref?: HTMLElement | null;
  };
  type Props = (Common & Omit<HTMLButtonAttributes, 'class' | 'children'> & { href?: undefined })
    | (Common & Omit<HTMLAnchorAttributes, 'class' | 'children'> & { href: string });

  let { variant = 'default', size = 'md', class: cls = '', href, type, children, ref = $bindable(null), ...rest }: Props = $props();
  const classes = $derived(buttonClass({ variant, size, class: cls }));
</script>

{#if href !== undefined}
  <a {href} class={classes} bind:this={ref} {...rest as Omit<HTMLAnchorAttributes, 'class' | 'children'>}>{@render children?.()}</a>
{:else}
  <button type={(type as HTMLButtonAttributes['type']) ?? 'button'} class={classes} bind:this={ref} {...rest as Omit<HTMLButtonAttributes, 'class' | 'children'>}>{@render children?.()}</button>
{/if}
