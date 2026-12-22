<script lang="ts">
  /* "Check yourself": the recall questions students wrote for one resource (registry/<subject>/recall.json), shown
     under it once a student has watched or read it. A flashcard hides its answer until "Show answer"; a
     multiple-choice question marks the pick right or wrong, highlights the right option and shows the reason if
     there is one. Nothing is saved: it's a quick self-check, not a score. The questions are labelled as written by
     students and checked by a maintainer, and the "Add a question" link opens the recall form for this resource. */
  import { Button } from '../ui/button';
  import type { RecallItem } from '../../lib/papers/registry';

  let { items, addUrl }: { items: RecallItem[]; addUrl: string } = $props();

  let picks = $state<Record<string, number>>({});
  let shown = $state<Record<string, boolean>>({});
  const done = $derived(items.filter((x) => (x.kind === 'mcq' ? picks[x.id] !== undefined : shown[x.id])).length);
  const right = $derived(items.filter((x) => x.kind === 'mcq' && picks[x.id] === x.answer).length);
  const mcqs = $derived(items.filter((x) => x.kind === 'mcq').length);
  const authors = $derived([...new Map(items.filter((x) => x.by).map((x) => [x.by!.github ?? x.by!.name, x.by!])).values()]);
  const L = 'ABCDE';

  function reset() { picks = {}; shown = {}; }
</script>

<details class="rq">
  <summary>Check yourself <span class="rq-n">{items.length} question{items.length === 1 ? '' : 's'}</span></summary>
  <ol class="rq-list">
    {#each items as x (x.id)}
      <li class="rq-item">
        <p class="rq-q">{x.q}</p>
        {#if x.kind === 'card'}
          {#if shown[x.id]}
            <p class="rq-a">{x.a}</p>
            {#if x.why}<p class="rq-why">{x.why}</p>{/if}
          {:else}
            <Button class="rq-show" onclick={() => (shown[x.id] = true)}>Show answer</Button>
          {/if}
        {:else}
          {@const pick = picks[x.id]}
          <div class="rq-opts" role="group" aria-label="Options">
            {#each x.options as o, i (i)}
              <button type="button" disabled={pick !== undefined}
                class:right={pick !== undefined && i === x.answer} class:wrong={pick === i && i !== x.answer}
                onclick={() => (picks[x.id] = i)}><b>{L[i]}</b><span>{o}</span></button>
            {/each}
          </div>
          {#if pick !== undefined}
            <p class="rq-verdict" class:ok={pick === x.answer} aria-live="polite">{pick === x.answer ? 'Correct.' : `Not quite: it's ${L[x.answer]}.`}</p>
            {#if x.why}<p class="rq-why">{x.why}</p>{/if}
          {/if}
        {/if}
      </li>
    {/each}
  </ol>
  <div class="rq-foot">
    {#if done === items.length && items.length > 0}
      <span class="rq-score">{mcqs ? `${right} of ${mcqs} multiple choice right.` : 'All done.'}</span>
      <Button onclick={reset}>Try again</Button>
    {/if}
    <span class="rq-credit">Written by {authors.length ? authors.map((a) => a.name).join(', ') : 'students'}, checked by a maintainer.</span>
    <a class="rq-add" href={addUrl} target="_blank" rel="noopener">Add a question</a>
  </div>
</details>

<style>
  .rq { margin-top: 6px; border: 1px solid var(--rim); border-radius: var(--r-md); padding: 0 12px; }
  .rq[open] { padding-bottom: 10px; }
  .rq summary { cursor: pointer; padding: 8px 0; font-size: 13.5px; font-weight: 700; }
  .rq-n { margin-left: 6px; font: 600 11px/1 var(--f-mono); color: var(--muted); }
  .rq-list { margin: 0; padding: 0 0 0 20px; display: flex; flex-direction: column; gap: 12px; }
  .rq-item { font-size: 14px; }
  .rq-item p { margin: 0; }
  .rq-q { font-weight: 600; margin-bottom: 6px !important; }
  .rq-a { padding: 6px 10px; border-left: 3px solid var(--good); background: color-mix(in srgb, var(--good) 8%, transparent); border-radius: var(--r-sm); }
  .rq-why { margin-top: 4px !important; font-size: 13px; color: var(--muted); }
  :global(.btn.rq-show) { font-size: 12.5px; }
  .rq-opts { display: flex; flex-direction: column; gap: 5px; }
  .rq-opts button { display: flex; align-items: baseline; gap: 8px; text-align: left; font: inherit; color: inherit; padding: 7px 10px;
    border: 1px solid var(--rim); background: var(--raised); box-shadow: inset 0 1px 0 var(--hl); border-radius: var(--r-md); cursor: pointer; }
  .rq-opts button b { font: 700 11px/1.4 var(--f-mono); color: var(--muted); }
  .rq-opts button:hover:not(:disabled) { border-color: var(--accent); }
  .rq-opts button:disabled { cursor: default; }
  .rq-opts button.right { border-color: var(--good); box-shadow: inset 0 0 0 1px var(--good); color: var(--good); }
  .rq-opts button.right b { color: var(--good); }
  .rq-opts button.wrong { border-color: var(--bad); color: var(--bad); text-decoration: line-through; }
  .rq-verdict { margin-top: 5px !important; font-weight: 700; color: var(--bad); }
  .rq-verdict.ok { color: var(--good); }
  .rq-foot { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--line); font-size: 12px; color: var(--muted); }
  .rq-score { font-weight: 700; color: inherit; }
  .rq-credit { flex: 1; min-width: 12em; }
  .rq-add { font-weight: 600; color: var(--accent); text-decoration: none; }
  .rq-add:hover { text-decoration: underline; }
</style>
