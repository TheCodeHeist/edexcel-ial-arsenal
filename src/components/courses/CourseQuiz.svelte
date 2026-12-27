<script lang="ts">
  /* A course quiz: a few quick questions, each marked as soon as an answer is picked, with the reason shown after.
     Answering every question finishes the lesson. It's a revision check written for the course, so its score isn't
     kept: trying again starts it fresh. Questions, options and reasons arrive as HTML made at build time
     (lessonText.ts), because they hold maths. */
  import * as RadioGroup from '../ui/radio-group';
  import { Button } from '../ui/button';
  import { setDone } from './progress.svelte';

  let { subject, lesson, questions, preview = false, finish = true }: {
    subject: string;
    lesson: string;
    questions: { q: string; options: { html: string; text: string }[]; answer: number; why?: string }[];
    /** the course builder's preview: works the same, but finishing it doesn't tick the lesson */
    preview?: boolean;
    /** answering it all finishes the lesson: only when it's the lesson's one quiz */
    finish?: boolean;
  } = $props();

  const L = 'ABCDE';
  let picks = $state<Record<number, number>>({});
  let round = $state(0);
  const answered = $derived(Object.keys(picks).length);
  const right = $derived(questions.filter((x, i) => picks[i] === x.answer).length);

  function pick(i: number, o: number) {
    if (picks[i] !== undefined) return;
    picks[i] = o;
    if (!preview && finish && Object.keys(picks).length === questions.length) setDone(subject, lesson, true);
  }
  function again() { picks = {}; round++; }
</script>

{#key round}
<ol class="cq">
  {#each questions as x, i (i)}
    {@const p = picks[i]}
    <li class="cq-item">
      <div class="cq-q">{@html x.q}</div>
      <RadioGroup.Root label={`Question ${i + 1}`} class="cq-opts" value={p === undefined ? undefined : L[p]} onValueChange={(v) => v && pick(i, L.indexOf(v))}>
        {#each x.options as o, k (k)}
          {@const tone = p === undefined ? undefined : k === x.answer ? 'good' : k === p ? 'bad' : undefined}
          <div class={['cq-o', tone && `tone-${tone}`]}>
            <RadioGroup.Item value={L[k]} size="lg" {tone} disabled={p !== undefined && k !== p}
              aria-label={`${L[k]}: ${o.text}${tone === 'good' ? ', the right answer' : tone === 'bad' ? ', wrong' : ''}`}>{L[k]}</RadioGroup.Item>
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <span class="cq-ot" onclick={() => pick(i, k)}>{@html o.html}</span>
          </div>
        {/each}
      </RadioGroup.Root>
      {#if p !== undefined}
        <p class={['cq-v', p === x.answer ? 'ok' : 'no']} aria-live="polite">{p === x.answer ? 'Right.' : `Not quite: it's ${L[x.answer]}.`}</p>
        {#if x.why}<div class="cq-why">{@html x.why}</div>{/if}
      {/if}
    </li>
  {/each}
</ol>
{/key}
<p class="cq-foot">
  {#if answered === questions.length}
    <span class="cq-score">{right} of {questions.length} right.</span>
    <Button onclick={again}>Try again</Button>
  {:else}
    <span class="cq-score">{answered} of {questions.length} answered</span>
  {/if}
</p>

<style>
  .cq{display:flex;flex-direction:column;gap:22px;margin:0;padding:0;list-style:none;counter-reset:q}
  .cq-item{counter-increment:q}
  .cq-q{font-size:15.5px;line-height:1.55}
  .cq-q::before{content:counter(q) ". ";font-weight:700;color:var(--muted);float:left;margin-right:6px}
  .cq-q :global(p){margin:0 0 10px}
  .cq :global(.cq-opts){display:flex;flex-direction:column;gap:8px}
  .cq-o{display:flex;align-items:center;gap:12px;padding:8px 12px;border:1px solid var(--hair);border-radius:var(--r-md);background:var(--card)}
  .cq-o.tone-good{border-color:var(--good);background:color-mix(in srgb,var(--good) 10%,var(--card))}
  .cq-o.tone-bad{border-color:var(--bad);background:color-mix(in srgb,var(--bad) 8%,var(--card))}
  .cq-ot{flex:1;min-width:0;cursor:pointer;line-height:1.45}
  .cq-v{margin:10px 0 0;font-weight:650}
  .cq-v.ok{color:var(--good)} .cq-v.no{color:var(--bad)}
  .cq-why{margin-top:4px;color:var(--muted);font-size:14px;line-height:1.55}
  .cq-why :global(p){margin:0 0 6px}
  .cq-foot{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:22px 0 0}
  .cq-score{font:600 13px/1.2 var(--f-mono);color:var(--muted)}
</style>
