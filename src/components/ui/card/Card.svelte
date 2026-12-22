<script lang="ts">
  /* Card (design-system/ui/card.md): a box that holds one thing (a resource, a settings group, a choice). With
     `href` the whole card is a link, with `onclick` a button; otherwise `as` picks the element (div by default; li in
     a list, section with a heading, article for something that stands on its own). Everything else passes through. */
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { cardClass, type CardVariant } from './variants';

  type Props = Omit<HTMLAttributes<HTMLElement>, 'class' | 'children'> & {
    /** surface (default): the page's card; inset: a card inside a surface, a dialog or a popover */
    variant?: CardVariant;
    as?: 'div' | 'li' | 'section' | 'article' | 'aside' | 'header';
    href?: string;
    target?: string;
    rel?: string;
    class?: string;
    children?: Snippet;
    ref?: HTMLElement | null;
  };

  let { variant = 'surface', as = 'div', href, class: cls = '', children, ref = $bindable(null), ...rest }: Props = $props();
  const press = $derived(href !== undefined || rest.onclick !== undefined);
  const classes = $derived(cardClass({ variant, link: press, class: cls }));
</script>

{#if href !== undefined}
  <a {href} class={classes} bind:this={ref} {...rest}>{@render children?.()}</a>
{:else if rest.onclick !== undefined}
  <button type="button" class={classes} bind:this={ref} {...rest}>{@render children?.()}</button>
{:else}
  <svelte:element this={as} class={classes} bind:this={ref} {...rest}>{@render children?.()}</svelte:element>
{/if}
