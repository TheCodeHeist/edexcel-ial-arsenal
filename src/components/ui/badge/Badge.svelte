<script lang="ts">
  /* Badge (design-system/ui/badge.md): a small label that says what something is (a topic, a unit, a kind, a score,
     a count). Squared-off corners, so it never looks like a pill you can press. With `href` it is a link (a topic chip
     that takes you to the topic); with `onclick` a <button> (an example to try); otherwise a <span>. Everything else
     passes straight through. */
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { badgeClass, type BadgeSize, type BadgeTone, type BadgeVariant } from './variants';

  type Props = Omit<HTMLAttributes<HTMLElement>, 'class' | 'children'> & {
    /** neutral by default; accent, good, warn, bad, or hue (the subject's or the place's --hue) */
    tone?: BadgeTone;
    /** soft (a tint) by default; outline; count (the round number on a button: "3 filters") */
    variant?: BadgeVariant;
    /** lg for a result you read at a glance (a mark: 3/4) */
    size?: BadgeSize;
    href?: string;
    class?: string;
    children?: Snippet;
  };

  let { tone = 'neutral', variant = 'soft', size = 'md', href, class: cls = '', children, ...rest }: Props = $props();
  const press = $derived(href !== undefined || rest.onclick !== undefined);
  const classes = $derived(badgeClass({ tone, variant, size, link: press, class: cls }));
</script>

{#if href !== undefined}
  <a {href} class={classes} {...rest}>{@render children?.()}</a>
{:else if rest.onclick !== undefined}
  <button type="button" class={classes} {...rest}>{@render children?.()}</button>
{:else}
  <span class={classes} {...rest}>{@render children?.()}</span>
{/if}
