<script lang="ts">
  /* Biology Unit 5's last question is about a scientific article students get before the exam. The article is
     bound into the question paper as its own booklet; the pipeline renders its pages whole (segment.py article()),
     and this shows them with the question, folded away until the student opens them. Used by the paper page
     (rendered once, no script), the mock paper, the question bank and topic pages. */
  import { CROPS_BASE } from '../../lib/papers/crops';

  let { pages, number, open = false }: { pages: { src: string; w: number; h: number }[]; number: number; open?: boolean } = $props();
  const size = (c: { w: number; h: number }) => ({ width: Math.round((c.w * 96) / 150), height: Math.round((c.h * 96) / 150) });
</script>

{#if pages.length}
  <details class="ms article" {open}>
    <summary>Scientific article for Question {number} ({pages.length} {pages.length === 1 ? 'page' : 'pages'})</summary>
    <p class="article-note">You get this article a few weeks before the exam. Read it first: the questions point to its paragraphs.</p>
    {#each pages as c, i}
      <img class="crop" src={`${CROPS_BASE}/${c.src}`} {...size(c)} loading="lazy" decoding="async" alt={`Scientific article, page ${i + 1}`} />
    {/each}
  </details>
{:else}
  <p class="ms-missing">This copy of the paper doesn't include the scientific article Question {number} is about, so it can't be answered here. If you have the article, you can still read the questions and the mark scheme.</p>
{/if}
