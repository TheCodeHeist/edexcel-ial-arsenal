<script lang="ts">
  /* The "Solve" switch on a past-paper page (place="top", in the paper's nav), and the marking bar under the last
     question (place="bottom"): progress, "Mark whole paper" (MCQs against their keys, everything else with Kernel,
     one request per question), the score, clearing the paper's answers, and saving or loading a copy of them (to
     carry to another device: answers live only in this browser). */
  import { onMount } from 'svelte';
  import { toast } from '../ui/toast';
  import { ask } from '../ui/alert-dialog';
  import { solve, parts, initSolve, setSolveOn, totals, answered, stale, clearAnswers, exportAnswers, importAnswers, CopyError } from '../../lib/papers/solve.svelte';
  import { store } from '../../lib/util';
  import { checkOrQueue } from '../../lib/papers/marker';

  let { paper, place }: { paper: string; place: 'top' | 'bottom' } = $props();

  const t = $derived(totals());
  const ordered = $derived([...parts.values()].sort((x, y) => x.order - y.order));
  /* what "Mark whole paper" will do: parts answered but not (currently) marked */
  const todo = $derived(ordered.filter((p) => { const a = solve.answers[p.key]; return answered(a, p.kind) && (!a.result || stale(a)); }));
  const requests = $derived(new Set(todo.filter((p) => !(p.kind === 'mcq' && p.answer)).map((p) => p.q)).size);
  const queuedN = $derived(Object.keys(solve.queued).length);
  let error = $state('');
  let ctl: AbortController | null = null;

  async function markAll() {
    if (solve.marking) { solve.marking.stop(); return; }
    error = '';
    ctl = new AbortController();
    const c = ctl;
    solve.marking = { done: 0, total: requests, stop: () => c.abort() };
    try {
      const waiting = await checkOrQueue(todo, c.signal, (done, total) => { if (solve.marking) solve.marking = { ...solve.marking, done, total }; });
      if (waiting) error = `You're offline: ${waiting} part${waiting === 1 ? '' : 's'} will be marked as soon as you're back online.`;
    } catch (e) {
      const m = (e as Error).message;
      if (!c.signal.aborted) error = m;
    } finally {
      solve.marking = null; ctl = null;
    }
  }

  // done straight away, with Undo on a toast: no "are you sure?" for the student who meant it
  function clear() {
    toast('Cleared your answers and marks for this paper.', { action: { label: 'Undo', run: clearAnswers() } });
  }

  /* ---------- a copy of the answers ---------- */
  let note = $state('');
  let noteHref = $state('');
  let opener: HTMLInputElement | undefined = $state();
  const title = () => document.title.split(' · ')[0] || 'paper';
  async function saveCopy() {
    note = ''; noteHref = '';
    const file = exportAnswers(title());
    // on a phone or tablet, the share sheet (AirDrop, Nearby Share, Drive, a chat with yourself) beats a download
    try {
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `My answers: ${title()}` });
        return;
      }
    } catch (e) { if ((e as Error).name === 'AbortError') return; }
    const url = URL.createObjectURL(file);
    const link = Object.assign(document.createElement('a'), { href: url, download: file.name });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    note = `Saved ${file.name}. Open this page on your other device and load it there.`;
  }
  async function loadCopy(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    note = ''; noteHref = '';
    try {
      const n = await importAnswers(file, (k) => ask({
        title: 'Replace your answers?',
        description: `The copy has answers for ${k} part${k === 1 ? '' : 's'} you've already answered here. Loading it replaces yours with the copy's.`,
        confirm: 'Use the copy', cancel: 'Keep mine', tone: 'danger',
      }));
      if (n) note = `Loaded ${n} answer${n === 1 ? '' : 's'} from the copy.`;
    } catch (err) { note = (err as Error).message; noteHref = err instanceof CopyError ? err.href ?? '' : ''; }
  }

  /* Safari (iPhone, iPad) clears what a site stores once it hasn't been opened for 7 days, unless it is on the Home
     Screen. Say so once, where it matters: on the bar under someone's answers. */
  let iosTip = $state(false);
  onMount(() => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    iosTip = ios && !installed && !store.get<boolean>('solve-ios-tip', false);
  });
  function hideTip() { iosTip = false; store.set('solve-ios-tip', true); }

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
    <div class="sb-copy">
      <button type="button" class="linkish" disabled={!t.answered} onclick={saveCopy}>Save a copy of my answers</button>
      <span aria-hidden="true">·</span>
      <button type="button" class="linkish" onclick={() => opener?.click()}>Load a copy</button>
      <input bind:this={opener} type="file" accept=".json,application/json" hidden onchange={loadCopy} />
      <span class="sb-why">Answers are kept in this browser only: a copy carries them to another device.</span>
    </div>
    {#if note}<p class="sb-note" role="status">{note}{#if noteHref} <a href={noteHref}>{noteHref.startsWith('/papers') && noteHref.includes('/mock') ? 'the mock' : 'the paper'}</a>{/if}</p>{/if}
    {#if iosTip && t.answered}
      <p class="sb-tip">On iPhone and iPad, Safari deletes a site's saved answers if you don't open it for a week.
        To keep them, add this site to your Home Screen (Share, then Add to Home Screen) or save a copy.
        <button type="button" class="linkish" onclick={hideTip}>Got it</button></p>
    {/if}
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
    {#if !solve.online}
      <p class="sb-off" role="status">You're offline. Your answers still save here{queuedN ? `, and ${queuedN} part${queuedN === 1 ? '' : 's'} will be marked when you're back online` : '; marking with Kernel waits until you are back online'}.</p>
    {/if}
    {#if solve.marking}<p class="sr-only" aria-live="polite">Marking question {solve.marking.done} of {solve.marking.total}.</p>{/if}
    {#if error}<p class="sb-err" role="alert">{error}{#if solve.online} <button type="button" class="linkish" onclick={settings}>Kernel settings</button>{/if}</p>{/if}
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
  .sb-off { margin: 0; padding: 8px 10px; border-radius: 10px; font-size: 13px; background: color-mix(in srgb, var(--muted) 12%, transparent); }
  .sb-copy { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; font-size: 13px; color: var(--muted); }
  .sb-copy .linkish:disabled { opacity: .45; cursor: default; }
  .sb-why { flex-basis: 100%; font-size: 12px; }
  .sb-tip { margin: 0; padding: 8px 10px; border-radius: 10px; font-size: 13px; background: color-mix(in srgb, var(--amph) 12%, transparent); }
  .sb-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: sb-spin .8s linear infinite; }
  @keyframes sb-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .sb-spin { animation-duration: 2.4s; } }
  :global(:root[data-surface="phone"]) .sb-top { flex: 1 1 100%; }
  :global(:root[data-surface="phone"]) .sb-top .sb-toggle { flex: 1; }
  :global(:root[data-surface="phone"]) .sb-acts { margin-left: 0; width: 100%; }
  :global(:root[data-surface="phone"]) .sb-acts .btn { flex: 1; justify-content: center; }
  @media print { .sb, .sb-top { display: none !important; } }
</style>
