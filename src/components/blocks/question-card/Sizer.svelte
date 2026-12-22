<script lang="ts">
  /* The question-size buttons for questions Svelte draws (the bank, mocks). They share the choice with the Astro
     pages' buttons through cropSize.ts, so every question on the page, and every page after, is the same size. */
  import { onMount } from 'svelte';
  import { SIZE_STEPS, readCropSize, setCropSize, stepCropSize, onCropSize } from '../../../lib/papers/cropSize';

  let z = $state(1);
  onMount(() => {
    z = readCropSize();
    if (z !== 1) setCropSize(z);    // the bank and mocks have no boot script to set it before the page is drawn
    return onCropSize((v) => (z = v));
  });
  const pct = $derived(`${Math.round(z * 100)}%`);
</script>

<span class="pq-size" role="group" aria-label="Question size">
  <button type="button" class="pq-size-b" aria-label="Make the question smaller" title="Smaller" disabled={z === SIZE_STEPS[0]} onclick={() => stepCropSize(-1)}>−</button>
  <button type="button" class="pq-size-v" aria-label={`Question size: ${pct}. Back to printed size`} title="Back to printed size" disabled={z === 1} onclick={() => stepCropSize(0)}>{pct}</button>
  <button type="button" class="pq-size-b" aria-label="Make the question bigger" title="Bigger" disabled={z === SIZE_STEPS[SIZE_STEPS.length - 1]} onclick={() => stepCropSize(1)}>+</button>
</span>
