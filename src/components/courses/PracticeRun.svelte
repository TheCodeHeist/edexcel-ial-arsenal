<script lang="ts">
  /* Runs a practice lesson's questions (PracticeSet.astro) one at a time, the way a course would: numbered pages over
     the set, then under the open question "How did it go?" with three honest answers (all the marks, some, not yet).
     Answering moves on to the next question not yet done. After the last one comes a summary: how many went fully
     right, and the ones to look at again, each a button back to it. Finishing the set ticks the lesson off, as
     "Done" would (progress.svelte.ts).

     The answers are the student's own marking against Pearson's mark scheme, never ours, and they are kept in this
     browser (arsenal-course-practice-<subject>, by lesson key, then by part, so they follow the question when a new
     series changes the set), so coming back shows where they were or their summary.
     The question cards themselves are drawn at build time; this only shows one and hides the rest. */
  import { onMount, tick } from 'svelte';
  import { Button } from '../ui/button';
  import { Pagination } from '../ui/pagination';
  import { Progress } from '../ui/progress';
  import { store } from '../../lib/util';
  import { setDone } from './progress.svelte';

  type Mark = 'all' | 'some' | 'none';
  let { subject, lesson, items, next, course }: {
    subject: string;
    /** the lesson's progress key */
    lesson: string;
    /** each part's id (paper/label), so saved answers follow the question even if the set changes */
    items: { id: string; name: string; marks: number }[];
    /** the next lesson's address, for the summary's button */
    next?: string;
    course: string;
  } = $props();

  const KEY = `course-practice-${subject}`;
  type Saved = Record<string, Record<string, Mark>>;
  let marks = $state<(Mark | null)[]>([]);
  let i = $state(0);
  let summary = $state(false);
  let box = $state<HTMLElement>();
  let cards: HTMLElement[] = [];

  const answered = $derived(marks.filter(Boolean).length);
  const full = $derived(marks.filter((m) => m === 'all').length);
  const again = $derived(items.map((x, n) => ({ ...x, n, mark: marks[n] })).filter((x) => x.mark !== 'all'));

  onMount(() => {
    cards = [...document.querySelectorAll<HTMLElement>(`[data-ps="${CSS.escape(lesson)}"] .ps-q`)];
    const saved = store.get<Saved>(KEY, {})[lesson];
    marks = items.map((x) => saved?.[x.id] ?? null);
    const first = marks.findIndex((m) => !m);
    if (first < 0) summary = true;
    else i = first;
  });

  // one card at a time; none while the summary shows
  $effect(() => { cards.forEach((c, n) => (c.hidden = summary || n !== i)); });

  function save() {
    const all = store.get<Saved>(KEY, {});
    all[lesson] = Object.fromEntries(items.flatMap((x, n) => (marks[n] ? [[x.id, marks[n]]] : [])));
    store.set(KEY, all);
  }

  async function show(n: number) {
    summary = false;
    i = n;
    await tick();
    cards[n]?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  async function mark(m: Mark) {
    marks[i] = m;
    save();
    const after = marks.findIndex((x, n) => !x && n > i);
    const before = marks.findIndex((x) => !x);
    const to = after >= 0 ? after : before;
    if (to >= 0) return show(to);
    setDone(subject, lesson, true);
    summary = true;
    await tick();
    box?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function restart() {
    marks = items.map(() => null);
    save();
    show(0);
  }

  const words: Record<Mark, string> = { all: 'All the marks', some: 'Some of them', none: 'Not yet' };
</script>

<div class="pr" bind:this={box}>
  {#if summary}
    <section class="pr-sum" aria-labelledby="pr-sum-h">
      <h3 id="pr-sum-h">{full === items.length ? 'Every question, full marks' : `Full marks on ${full} of ${items.length}`}</h3>
      <Progress value={full / items.length} tone="good" label={`Full marks on ${full} of ${items.length}`} class="pr-bar" />
      {#if again.length}
        <p class="pr-note">Look at these again: watch the lesson's video on the idea, then try the question once more.</p>
        <ul class="pr-again">
          {#each again as x (x.n)}
            <li>
              <span><b>{x.name}</b><small>{x.marks} {x.marks === 1 ? 'mark' : 'marks'} · {x.mark ? words[x.mark] : 'skipped'}</small></span>
              <Button size="sm" onclick={() => show(x.n)}>Look again</Button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="pr-note">Nothing to go back to here.</p>
      {/if}
      <p class="pr-acts">
        <Button variant="primary" href={next ?? course}>{next ? 'Next lesson' : 'Back to the course'}</Button>
        <Button onclick={restart}>Start the set again</Button>
      </p>
      <p class="pr-small">This lesson is ticked off. Your marks stay in this browser.</p>
    </section>
  {:else if items.length}
    <div class="pr-how" role="group" aria-labelledby="pr-how-h">
      <p id="pr-how-h" class="pr-q">How did it go?{#if marks[i]} <small>You said: {words[marks[i]!]}</small>{/if}</p>
      <div class="pr-btns">
        <Button onclick={() => mark('all')}>All the marks</Button>
        <Button onclick={() => mark('some')}>Some of them</Button>
        <Button onclick={() => mark('none')}>Not yet</Button>
      </div>
    </div>
    <div class="pr-nav">
      <Pagination label="Questions" page={i + 1} pages={items.length} onpage={(n) => show(n - 1)} />
      <span class="pr-count">{answered} of {items.length} done</span>
    </div>
  {/if}
</div>

<style>
  .pr{display:flex;flex-direction:column;gap:14px;scroll-margin-top:90px}
  .pr-how{display:flex;flex-direction:column;gap:8px;padding:14px 16px;border:1px solid var(--rim);border-radius:var(--r-md)}
  .pr-q{margin:0;font-weight:650}
  .pr-q small{margin-left:8px;font-weight:400;color:var(--muted)}
  .pr-btns{display:flex;flex-wrap:wrap;gap:8px}
  .pr-nav{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 16px}
  .pr-count{font:600 11.5px/1.4 var(--f-mono);color:var(--muted)}
  .pr-sum{display:flex;flex-direction:column;gap:10px;padding:18px;border:1px solid var(--rim);border-radius:var(--r-md)}
  .pr-sum h3{margin:0;font-size:20px}
  .pr-sum :global(.pr-bar){width:100%;max-width:320px}
  .pr-note,.pr-small{margin:0;color:var(--muted)}
  .pr-small{font-size:13px}
  .pr-again{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}
  .pr-again li{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--hair)}
  .pr-again span{display:flex;flex-direction:column;gap:2px}
  .pr-again small{font-size:12.5px;color:var(--muted)}
  .pr-acts{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 0}
</style>
