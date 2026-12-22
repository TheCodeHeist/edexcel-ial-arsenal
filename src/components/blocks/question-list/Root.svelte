<script lang="ts">
  /* Question list (design-system/ui/question-list.md): the window of questions beside a paper, a topic, a search or
     a mock (<aside id="pq-ex">), with its head, its list, and the dimmed page behind it on a phone. Docking,
     dropping down and resizing are explorerDock.ts's, through the data-ex-* attributes. top sits above the list
     (the type filter), foot under it (a pager, a score). Root.astro is the same for the paper and topic pages. */
  import type { Snippet } from 'svelte';
  import Head from './Head.svelte';

  let { label, cap, title, noun, top, foot, children }: {
    label: string;
    /** small line above the title: "Questions · 12" */
    cap: string;
    title: string;
    /** what the buttons' names call the window: "questions", "results" */
    noun: string;
    top?: Snippet;
    foot?: Snippet;
    children: Snippet;
  } = $props();
</script>

<aside class="pq-ex" id="pq-ex" aria-label={label}>
  <Head {cap} {title} {noun} />
  {@render top?.()}
  <div class="pq-ex-body">{@render children()}</div>
  {@render foot?.()}
</aside>
<div class="pq-ex-bg" data-ex-close aria-hidden="true"></div>
