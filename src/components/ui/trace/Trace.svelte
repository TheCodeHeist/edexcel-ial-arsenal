<script lang="ts">
  /* Trace: the steps an AI took while answering, shown above its answer (design-system/ui/trace.md). Kernel only
     changes the site through its tools, so this is the honest record of what it actually did ("Opened WPH11 Jan 2019
     Q3", "Set the voltage to 6 V"), as opposed to what its words claim.

     While the answer is being written (`live`), the newest step pulses and the list stays open. Once it's done
     every step gets a tick, and a long trace (more than three steps) folds into one line, "What Kernel did · 5 steps",
     that opens on a press, so the answer itself comes first. */
  import { untrack } from 'svelte';

  let { steps, live = false, label = 'Steps', class: cls = '' }: {
    /** what was done, oldest first, each a short past-tense line */
    steps: string[];
    /** still working: the last step is the one in progress */
    live?: boolean;
    /** what the list is, for the folded line and screen readers: "What Kernel did" */
    label?: string;
    class?: string;
  } = $props();

  const FOLD_OVER = 3;
  let open = $state(untrack(() => live || steps.length <= FOLD_OVER));
  // when the answer finishes, a long trace folds away; a short one stays open
  let was = untrack(() => live);
  $effect(() => {
    if (was && !live) open = steps.length <= FOLD_OVER;
    was = live;
  });
  const id = `trace-${Math.random().toString(36).slice(2, 8)}`;
</script>

<div class="ui-trace {cls}" data-live={live || undefined}>
  <button type="button" class="ui-trace-head" aria-expanded={open} aria-controls={id} onclick={() => (open = !open)}>
    {#if live}<span class="ui-trace-pulse" aria-hidden="true"></span>{:else}<svg class="ui-trace-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{/if}
    <span class="ui-trace-label">{live ? 'Working' : label}</span>
    <span class="ui-trace-count">{steps.length} step{steps.length === 1 ? '' : 's'}</span>
    <svg class="ui-trace-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
  </button>
  {#if open}
    <ol class="ui-trace-steps" {id} aria-label={label}>
      {#each steps as s, i (i)}
        <li data-now={live && i === steps.length - 1 ? '' : undefined}>{s}</li>
      {/each}
    </ol>
  {/if}
</div>
