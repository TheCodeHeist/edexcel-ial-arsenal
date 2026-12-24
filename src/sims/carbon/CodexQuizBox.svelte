<script lang="ts">
  /* Same visual markup as the site QuizBox, but the picked option lives in
     Codex's session state so inactive pages can release their DOM. */
  import { onMount } from 'svelte';
  let { prompt, options, answer, picked, onpick, focus = false }: {
    prompt: string; options: string[]; answer: string; picked: string | null;
    onpick: (option: string) => void; focus?: boolean;
  } = $props();
  let box: HTMLElement;
  onMount(() => { if (focus && !picked) box.querySelector('button')?.focus({ preventScroll: true }); });
  function choose(o: string, e: Event) {
    e.stopPropagation();
    if (picked === null) onpick(o);
  }
</script>

<div class="qz" bind:this={box}>
  <p>
    {#if picked}<span class="verdict {picked === answer ? 'ok' : 'no'}">{picked === answer ? 'Correct.' : 'Not quite. The answer is highlighted.'}</span>
    {:else}{prompt}{/if}
  </p>
  <div class="qo">
    {#each options as o (o)}
      <button type="button" disabled={picked !== null} class:right={picked !== null && o === answer} class:wrong={picked === o && o !== answer}
        onclick={(e) => choose(o, e)}><span>{o}</span></button>
    {/each}
  </div>
</div>
