<script lang="ts">
  /* The course page's main button: "Start the course" before any lesson is done, then "Continue" to the first lesson
     not yet finished, and "Go over it again" once every lesson is. Before it hydrates it links to the first lesson. */
  import { Button } from '../ui/button';
  import { isDone } from './progress.svelte';

  let { subject, lessons }: { subject: string; lessons: { key: string; title: string; href: string }[] } = $props();
  const started = $derived(lessons.some((l) => isDone(subject, l.key)));
  const next = $derived(lessons.find((l) => !isDone(subject, l.key)));
</script>

{#if !next}
  <Button variant="primary" href={lessons[0].href}>Go over it again</Button>
{:else if started}
  <Button variant="primary" href={next.href}>Continue: {next.title}</Button>
{:else}
  <Button variant="primary" href={lessons[0].href}>Start the course</Button>
{/if}
