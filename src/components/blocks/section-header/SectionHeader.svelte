<script lang="ts">
  /* Section header (design-system/ui/section-header.md) for Svelte: the same markup as SectionHeader.astro.
     children is the line under the heading; quiet hides it (still read out when shown). */
  import type { Snippet } from 'svelte';

  let { title, id, children, actions, quiet = false, class: cls = '' }: {
    title: string;
    id?: string;
    children?: Snippet;
    actions?: Snippet;
    quiet?: boolean;
    class?: string;
  } = $props();
</script>

<div class={['section-h', cls]}>
  <div>
    <h2 {id}>{title}</h2>
    {#if children}<p hidden={quiet}>{@render children()}</p>{/if}
  </div>
  {@render actions?.()}
</div>
