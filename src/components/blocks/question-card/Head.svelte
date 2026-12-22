<script lang="ts">
  /* The question card's header: its name (a link to it on its paper, when there is one), its marks, then whatever the
     page adds (badges, Ask Kernel, a score box), and the question-size buttons last. */
  import type { Snippet } from 'svelte';
  import Sizer from './Sizer.svelte';
  import { marksText } from './crop';

  let { title, href, marks, sizer = false, children }: {
    title: string;
    href?: string;
    /** a number reads "3 marks"; leave it out when the header shows a score instead */
    marks?: number;
    /** the − 100% + buttons (the redesign only; phones hide them) */
    sizer?: boolean;
    children?: Snippet;
  } = $props();
</script>

<div class="qhead">
  <h3>{#if href}<a {href}>{title}</a>{:else}{title}{/if}</h3>
  {#if marks !== undefined}<span class="marks">{marksText(marks)}</span>{/if}
  {@render children?.()}
  {#if sizer}<Sizer />{/if}
</div>
