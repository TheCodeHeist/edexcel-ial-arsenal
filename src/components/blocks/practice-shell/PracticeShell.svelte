<script lang="ts" generics="T extends string, Q extends PracticeQuestion<T>">
  /* The Practice tab of a lab. Eleven labs used to carry their own copy of this: a topic list with a score per topic
     (a select on narrow screens), the question with four options, the verdict, the working and why, then Next or
     Skip. One copy means a fix to how practice works (or looks on a phone) reaches every lab at once.

     The lab passes `make` (its question generator) and the names of its topics, and draws its own figure in the
     `figure` snippet, which gets the question and the option picked so far (null until the student answers). Leave
     out `topics` for a lab with no topic list: its topic then comes from the lab's own picker.

     kAnswer, kNext and kSnapshot let a lab's Kernel tools answer and move on, the same way a student would. */
  import { Button } from '../../ui/button';
  import { NativeSelect } from '../../ui/native-select';
  import type { Snippet } from 'svelte';
  import { record, type PScore, type PracticeQuestion } from './score';
  import { cardClass } from '../../ui/card';

  let {
    score,
    topic = $bindable('all' as T | 'all'),
    make,
    names,
    topics,
    spec,
    hidden = false,
    figureLabel = 'Figure',
    class: cls = '',
    figure,
  }: {
    score: PScore;
    topic?: T | 'all';
    /** Makes a fresh question on a topic, or on any topic for 'all'. */
    make: (t: T | 'all') => Q;
    /** The heading shown over each question. */
    names: Record<T, string>;
    /** The topic list, first entry usually ['all', 'Everything']. Leave out for no list. */
    topics?: readonly (readonly [T | 'all', string, ...unknown[]])[];
    /** Spec statements per topic, shown under its name in the list. */
    spec?: Partial<Record<T | 'all', string>>;
    hidden?: boolean;
    figureLabel?: string;
    class?: string;
    figure: Snippet<[Q, string | null]>;
  } = $props();

  // svelte-ignore state_referenced_locally
  let q = $state<Q>(make('all'));
  let picked = $state<string | null>(null);
  let lastTopic: T | 'all' = 'all';
  $effect(() => { if (topic !== lastTopic) { lastTopic = topic; next(); } });
  const ok = $derived(picked === q.answer);

  const tally = (t: T | 'all'): [number, number] => (t === 'all' ? [score.right, score.total] : score.by?.[t] ?? [0, 0]);

  function answer(o: string) {
    if (picked) return;
    picked = o;
    record(score, q.topic, o === q.answer);
  }
  function next() { q = make(topic); picked = null; }
  /* Picking the topic you're already on gives a new question, so the list doubles as a "another one" button. */
  function choose(t: T | 'all') { if (topic === t) next(); else topic = t; }

  export function kAnswer(o: string) { answer(o); }
  export function kNext() { next(); }
  export function kSnapshot() { return { q, picked, ok }; }
</script>

<main class="layout practice {cls}" {hidden}>
  {#if topics}
    <nav class={cardClass({ class: 'topics' })} aria-label="Practice topics">
      <div class="ph"><h2>Topics</h2></div>
      <label class="topicsel"><span class="sr">Topic</span>
        <NativeSelect bind:value={topic}>
          {#each topics as [t, name] (t)}<option value={t}>{name}</option>{/each}
        </NativeSelect>
      </label>
      <ul class="tlist">
        {#each topics as [t, name] (t)}
          {@const [r, n] = tally(t)}
          <li>
            <button type="button" class="titem" aria-pressed={topic === t} onclick={() => choose(t)}>
              <span class="tn">{name}</span>
              <span class="tm"><span>{spec?.[t] ?? ''}</span>{#if n}<b>{r}/{n}</b>{/if}</span>
            </button>
          </li>
        {/each}
      </ul>
    </nav>
  {/if}

  <section class={cardClass({ class: 'qpanel' })} aria-label="Question">
    {#key q}
      <div class="qbody swap">
        <h4>{names[q.topic]}</h4>
        <p class="qprompt">{q.prompt}</p>
        <div class="opts">
          {#each q.options as o (o)}
            <button type="button" disabled={!!picked} class:right={!!picked && o === q.answer} class:wrong={picked === o && o !== q.answer} onclick={() => answer(o)}>{o}</button>
          {/each}
        </div>
        {#if picked}
          <div class="reveal">
            <p class="verdict {ok ? 'ok' : 'no'}">{ok ? 'Correct.' : `Not quite: it’s ${q.answer}.`}</p>
            {#each q.working as w, i (i)}<div class="eq">{w}</div>{/each}
            <p class="why">{q.why}</p>
            <Button variant="primary" size="lg" onclick={next}>Next question</Button>
          </div>
        {:else}
          <Button onclick={next}>Skip</Button>
        {/if}
      </div>
    {/key}
  </section>

  <aside class={cardClass({ class: 'figure' })} aria-label={figureLabel}>
    {@render figure(q, picked)}
  </aside>
</main>
