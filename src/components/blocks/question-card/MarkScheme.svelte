<script lang="ts">
  /* A question's mark scheme: each part's rows as Pearson printed them (with the letter for a multiple-choice part),
     then the examiners' notes. Folded under a "Mark scheme" button by default; `as="section"` shows it open under a
     heading (a mock being marked), `as="bare"` gives just the rows (a card that is only the mark scheme). With
     `missing`, the line saying Pearson hasn't published it yet. */
  import Crops from './Crops.svelte';
  import type { CropLike, MsPart } from './crop';

  let { parts, notes = [], notesCap = 'Notes for examiners', notesAlt = 'Notes for examiners', labels = false,
    summary = 'Mark scheme', as = 'details', missing = false }: {
    parts: MsPart[];
    notes?: CropLike[];
    notesCap?: string;
    notesAlt?: string;
    /** each part's label above its rows (a question with several parts) */
    labels?: boolean;
    summary?: string;
    as?: 'details' | 'section' | 'bare';
    missing?: boolean;
  } = $props();
</script>

{#snippet body()}
  {#each parts as p}
    <div class="ms-part">
      {#if labels}<p class="plabel">{p.label}</p>{/if}
      {#if p.kind === 'mcq' && p.answer}<p class="answer">Answer: <b>{p.answer}</b></p>{/if}
      <Crops crops={p.ms} alt={`Mark scheme for ${p.label}`} />
    </div>
  {/each}
  {#if notes.length}
    <div class="ms-notes"><p class="ms-cap">{notesCap}</p><Crops crops={notes} alt={notesAlt} /></div>
  {/if}
{/snippet}

{#if missing}
  <p class="ms-missing">Mark scheme not published yet.</p>
{:else if as === 'details'}
  <details class="ms"><summary>{summary}</summary>{@render body()}</details>
{:else if as === 'section'}
  <div class="ms-section"><h4>{summary}</h4>{@render body()}</div>
{:else}
  {@render body()}
{/if}
