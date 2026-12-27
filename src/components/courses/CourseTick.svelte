<script lang="ts">
  /* The tick beside a spec point in a course: "I can do this". Saved at once (progress.svelte.ts). */
  import { Checkbox } from '../ui/checkbox';
  import { isDone, setDone } from './progress.svelte';

  let { subject, id, label }: { subject: string; id: string; label: string } = $props();
  const checked = $derived(isDone(subject, id));
</script>

<Checkbox class="ct" checked={checked} aria-label={`Done: ${label}`} onchange={(e) => setDone(subject, id, e.currentTarget.checked)} />

<style>
  :global(.ct){align-self:center}
</style>
