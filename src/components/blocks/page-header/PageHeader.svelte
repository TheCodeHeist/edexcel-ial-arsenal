<script lang="ts">
  /* Page header (design-system/ui/page-header.md) for Svelte: the same markup as PageHeader.astro, for the redesign
     pages drawn by a Svelte app (the labs' header, SimHeader.svelte). children is the lede; after holds anything
     else that belongs to the header, such as a lab's mode tabs. */
  import type { Snippet } from 'svelte';

  let { id, title, back, eyebrow, children, after, class: cls = '' }: {
    id: string;
    title: string;
    back?: { href: string; label: string };
    eyebrow?: string;
    children?: Snippet;
    after?: Snippet;
    class?: string;
  } = $props();
</script>

<section class={['pp-head', cls]} aria-labelledby={id}>
  {#if back}<a class="pp-back" href={back.href}><span aria-hidden="true">←</span> {back.label}</a>{/if}
  {#if eyebrow}<p class="s-eyebrow">{eyebrow}</p>{/if}
  <h1 {id}>{title}</h1>
  {#if children}<p class="lede">{@render children()}</p>{/if}
  {@render after?.()}
</section>
