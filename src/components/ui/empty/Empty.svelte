<script lang="ts">
  /* Empty (design-system/ui/empty.md): what a place says when it has nothing to show. A card with an optional
     heading and the words (and any buttons) as children, or a single line. Say what is missing and what to do. */
  import type { Snippet } from 'svelte';
  import { emptyClass, type EmptyVariant } from './variants';

  let { title, variant = 'card', class: cls = '', children }: { title?: string; variant?: EmptyVariant; class?: string; children?: Snippet } = $props();
</script>

{#if variant === 'line'}
  <p class={emptyClass({ variant, class: cls })}>{@render children?.()}</p>
{:else}
  <div class={emptyClass({ variant, class: cls })}>
    {#if title}<h3>{title}</h3>{/if}
    {@render children?.()}
  </div>
{/if}
