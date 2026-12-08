<script lang="ts">
  /* The "Solve" switch on a past-paper page (place="top", in the paper's nav), and the marking bar under the last
     question (place="bottom"): progress, "Mark whole paper" (MCQs against their keys, everything else with Kernel,
     one request per question), the score, and clearing the paper's answers. */
  import { onMount } from 'svelte';
  import { solve, parts, initSolve, setSolveOn, totals, answered, stale, clearAnswers } from '../../lib/papers/solve.svelte';
  import { checkParts } from '../../lib/papers/marker';

  let { paper, place }: { paper: string; place: 'top' | 'bottom' } = $props();

  const t = $derived(totals());
  const ordered = $derived([...parts.values()].sort((x, y) => x.order - y.order));
  /* what "Mark whole paper" will do: parts answered but not (currently) marked */
  const todo = $derived(ordered.filter((p) => { const a = solve.answers[p.key]; return answered(a, p.kind) && (!a.result || stale(a)); }));
  const requests = $derived(new Set(todo.filter((p) => !(p.kind === 'mcq' && p.answer)).map((p) => p.q)).size);
  let error = $state('');
  let ctl: AbortController | null = null;

  async function markAll() {
    if (solve.marking) { solve.marking.stop(); return; }
    error = '';
    ctl = new AbortController();
    const c = ctl;
    solve.marking = { done: 0, total: requests, stop: () => c.abort() };
    try {
      await checkParts(todo, c.signal, (done, total) => { if (solve.marking) solve.marking = { ...solve.marking, done, total }; });
    } catch (e) {
      const m = (e as Error).message;
      if (!c.signal.aborted) error = m;
    } finally {
      solve.marking = null; ctl = null;
    }
  }

  function clear() {
    if (!confirm('Clear all your answers and marks for this paper? This cannot be undone.')) return;
    clearAnswers();
  }

  async function settings() { (await import('../../lib/kernel/store.svelte')).openKernel('settings'); }

  onMount(() => { initSolve(paper); });
  const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
</script>

{#if place === 'top'}
  <div class="sb-top">
    <button type="button" class="btn sb-toggle" class:primary={solve.on} aria-pressed={solve.on} onclick={() => setSolveOn(!solve.on)}
      title={solve.on ? 'Hide the answer areas' : 'Answer the questions here: type, or write with a pen or finger, then get it marked'}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16l-1 4zM14 6l3 3" /></svg>
      {solve.on ? 'Solving' : 'Solve'}
    </button>
    {#if solve.on && t.parts}
      <span class="sb-stat">{t.answered}/{t.parts} answered{#if t.max} · <b>{t.got}/{t.max}</b>{/if}</span>
    {/if}
  </div>
{:else if solve.on && t.parts}
  <section class="sb panel" aria-label="Your answers">
    <div class="sb-row">
      <div class="sb-score">
        <span class="sb-big">{t.got}<small>/{t.max || 0}</small></span>
        <span class="sb-sub">{t.max ? `${pct(t.got, t.max)}% of the marks checked so far` : 'Nothing marked yet'} · {t.answered} of {t.parts} parts answered</span>
      </div>
      <div class="sb-acts">
        <button type="button" class="btn primary big" disabled={!todo.length && !solve.marking} onclick={markAll}>
          {#if solve.marking}<span class="sb-spin" aria-hidden="true"></span>Marking {solve.marking.done}/{solve.marking.total} · Stop
          {:else}Mark whole paper{/if}
        </button>
        <button type="button" class="btn" onclick={clear}>Clear my answers</button>
      </div>
    </div>
    {#if !solve.marking}
      <p class="sb-note">
        {#if todo.length}
          {todo.length} answered part{todo.length === 1 ? '' : 's'} still to mark{#if requests}: Kernel marks question by question, so that's {requests}
          request{requests === 1 ? '' : 's'} from your own AI allowance{/if}.
        {:else if t.answered}
          Everything you've answered is marked.
        {:else}
          Answer a question above, then check it on its own or mark the whole paper here.
        {/if}
      </p>
    {/if}
    {#if error}<p class="sb-err" role="alert">{error} <button type="button" class="linkish" onclick={settings}>Kernel settings</button></p>{/if}
    {#if solve.saveError}<p class="sb-err" role="alert">This browser is out of space for saved answers: your latest changes may not be kept. Clearing answers on papers you've finished frees space.</p>{/if}
  </section>
{/if}

<style>
  .sb-top { display: flex; align-items: center; gap: 8px; }
  .sb-toggle svg { width: 16px; height: 16px; }
  .sb-stat { font: 600 12px/1 var(--f-mono); color: var(--muted); }
  .sb-stat b { color: var(--ink); }
  .sb { margin-top: 16px; padding: 14px clamp(12px, 2.4vw, 22px); border-radius: var(--r-lg); display: flex; flex-direction: column; gap: 8px; }
  .sb-row { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
  .sb-score { display: flex; flex-direction: column; gap: 2px; }
  .sb-big { font: 700 30px/1 var(--f-display); }
  .sb-big small { font-size: 17px; color: var(--muted); }
  .sb-sub { font-size: 13px; color: var(--muted); }
  .sb-acts { margin-left: auto; display: flex; gap: 8px; flex-wrap: wrap; }
  .sb-note { margin: 0; font-size: 13px; color: var(--muted); }
  .sb-err { margin: 0; font-size: 13px; color: var(--bad); }
  .sb-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: sb-spin .8s linear infinite; }
  @keyframes sb-spin { to { transform: rotate(360deg); } }
  :global(:root[data-surface="phone"]) .sb-top { flex: 1 1 100%; }
  :global(:root[data-surface="phone"]) .sb-top .sb-toggle { flex: 1; }
  :global(:root[data-surface="phone"]) .sb-acts { margin-left: 0; width: 100%; }
  :global(:root[data-surface="phone"]) .sb-acts .btn { flex: 1; justify-content: center; }
  @media print { .sb, .sb-top { display: none !important; } }
</style>
