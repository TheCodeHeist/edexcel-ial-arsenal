<script lang="ts">
  /* "Continue your courses" (issue #11): the courses a student has open in a subject, newest first, each with the
     lesson they were last on, how far through they are, and a Continue button straight back to that lesson. Every
     lesson page records itself as its course's place to come back to (visit in progress.svelte.ts), so this needs
     nothing from the build. It renders nothing on the server and nothing for a student with no course open, so a new
     student never sees an empty box. */
  import { onMount } from 'svelte';
  import { Button } from '../ui/button';
  import { Card } from '../ui/card';
  import { Progress } from '../ui/progress';
  import { readRecent, doneIn, type RecentCourse } from './progress.svelte';

  let { subject, max = 3 }: { subject: string; max?: number } = $props();
  let list = $state<RecentCourse[]>([]);
  onMount(() => { list = readRecent(subject).slice(0, max); });
</script>

{#if list.length}
  <section class="cc-go" aria-labelledby="cc-go-h">
    <h2 id="cc-go-h" class="cc-go-h">Continue your {list.length === 1 ? 'course' : 'courses'}</h2>
    <ul>
      {#each list as c (c.prefix)}
        {@const n = doneIn(c.subject, c.prefix)}
        <Card as="li" variant="inset" class="cc-item"><div class="cc-row">
          <span class="cc-tx">
            <a href={c.href}>{c.title}</a>
            <small>{n >= c.total ? 'Finished. Last lesson' : 'Up to'}: {c.lesson.title}</small>
            <span class="cc-m">
              <Progress value={c.total ? n / c.total : 0} label={`${c.title} progress`} tone={n >= c.total ? 'good' : undefined} />
              <span>{n} of {c.total} lessons</span>
            </span>
          </span>
          <Button variant="primary" href={c.lesson.href}>{n >= c.total ? 'Open' : 'Continue'}</Button>
        </div></Card>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .cc-go{margin:0 0 24px}
  .cc-go-h{margin:0 0 8px;font:600 11px/1.45 var(--f-mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
  .cc-go ul{display:flex;flex-direction:column;gap:10px;margin:0;padding:0;list-style:none}
  :global(.flat) .cc-go :global(.cc-item){padding:14px 16px}
  .cc-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;text-align:left}
  .cc-tx{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0}
  .cc-tx a{font-weight:650;color:var(--ink);text-decoration:none}
  .cc-tx a:hover{color:var(--hue-ink);text-decoration:underline}
  .cc-tx small{font-size:13px;color:var(--muted)}
  .cc-m{display:inline-flex;align-items:center;gap:8px;font:600 12px/1.2 var(--f-mono);color:var(--muted)}
  .cc-m :global(.ui-progress){width:120px}
</style>
