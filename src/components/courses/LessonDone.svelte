<script lang="ts">
  /* The foot of a lesson: the lesson before, and "Done, next lesson", which marks this lesson finished and moves on.
     Once finished it can be taken back ("Mark as not done"). Opening a lesson makes it the course's place to come back to
     (visit, for the Continue cards). The last lesson's button leads back to the course page. */
  import { Button } from '../ui/button';
  import { Icon } from '../ui/icon';
  import { onMount } from 'svelte';
  import { isDone, setDone, visit } from './progress.svelte';

  let { subject, lesson, prev, next, course, title, courseTitle, total }: {
    subject: string;
    lesson: string;
    prev?: { href: string; title: string };
    next?: { href: string; title: string };
    course: string;
    /** this lesson's and its course's titles, and how many lessons the course has, for the Continue cards */
    title: string;
    courseTitle: string;
    total: number;
  } = $props();

  // this lesson is now where the student left off in its course
  onMount(() => visit({ subject, prefix: lesson.slice(0, lesson.lastIndexOf('/') + 1), title: courseTitle, href: course,
    lesson: { title, href: location.pathname }, total }));
  const done = $derived(isDone(subject, lesson));

  function finish() {
    setDone(subject, lesson, true);
    location.href = next?.href ?? course;
  }
</script>

<nav class="ld" aria-label="Lessons">
  {#if prev}<Button href={prev.href}><Icon name="chevron-left" />Previous</Button>{:else}<span></span>{/if}
  <span class="ld-r">
    {#if done}
      <span class="ld-ok"><Icon name="check" />Done</span>
      <Button variant="default" onclick={() => setDone(subject, lesson, false)}>Mark as not done</Button>
      {#if next}<Button variant="primary" href={next.href}>Next lesson<Icon name="chevron-right" /></Button>{/if}
    {:else}
      <Button variant="primary" onclick={finish}>{next ? 'Done, next lesson' : 'Done, back to the course'}<Icon name="chevron-right" /></Button>
    {/if}
  </span>
</nav>

<style>
  .ld{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}
  .ld-r{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;margin-left:auto}
  .ld-ok{display:inline-flex;align-items:center;gap:5px;font-weight:600;color:var(--good)}
  .ld-ok :global(svg){width:16px;height:16px}
</style>
