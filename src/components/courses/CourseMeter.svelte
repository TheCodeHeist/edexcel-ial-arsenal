<script lang="ts">
  /* How much of a course the student has finished: a bar and "3 of 12 lessons". `ids` are lesson keys. */
  import { Progress } from '../ui/progress';
  import { doneOf } from './progress.svelte';

  let { subject, ids, label }: { subject: string; ids: string[]; label: string } = $props();
  const n = $derived(doneOf(subject, ids));
</script>

<span class="cm">
  <Progress value={ids.length ? n / ids.length : 0} label={label} tone={n === ids.length && n > 0 ? 'good' : undefined} />
  <span class="cm-n">{n} of {ids.length} {ids.length === 1 ? 'lesson' : 'lessons'}</span>
</span>

<style>
  .cm{display:inline-flex;align-items:center;gap:8px;font:600 12px/1.2 var(--f-mono);color:var(--muted);white-space:nowrap}
  .cm :global(.ui-progress){width:88px}
</style>
