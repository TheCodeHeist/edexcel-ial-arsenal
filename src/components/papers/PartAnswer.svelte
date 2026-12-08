<script lang="ts">
  /* One part's answer area on a past-paper page, shown while "Solve" is on: A–D for a multiple-choice part, otherwise
     a text box or the pen pad (InkPad), whichever the student picks. "Check with Kernel" marks it against the mark
     scheme with the student's own AI; "Mark it myself" shows the mark scheme and takes their own score; an MCQ with
     a key checks itself. Answers and marks are kept in this browser (solve.svelte.ts). */
  import { onMount } from 'svelte';
  import type { PartKind } from '../../lib/papers/types';
  import type { KContext } from '../../lib/kernel/store.svelte';
  import type { BgCrop, Ink } from '../../lib/papers/ink';
  import {
    solve, parts, initSolve, edited, answerFor, save, setResult, answered, stale, inkPrefs, loadInkPrefs,
    type AnswerMode, type Letter, type PartInfo,
  } from '../../lib/papers/solve.svelte';
  import { checkParts } from '../../lib/papers/marker';
  import InkPad from './InkPad.svelte';

  /* `id` is where the answer is kept (the label on a paper page; a mock passes paper and label) and `q` the question
     it belongs to, for marking a question's parts together. */
  let { paper, q, label, id = label, kind, marks, answer, ctx, over = [], order }: {
    paper: string; q: number | string; label: string; id?: string; kind: PartKind; marks: number; answer?: Letter;
    ctx: KContext; over?: BgCrop[]; order: number;
  } = $props();

  // svelte-ignore state_referenced_locally
  const info: PartInfo = { key: id, label, q: String(q), order, kind, marks, answer, ctx, over };
  const a = $derived(solve.answers[id]);
  const isMcq = $derived(kind === 'mcq');
  const startOver = $derived(kind === 'draw' && over.length > 0);

  let root: HTMLDivElement | undefined = $state();
  let coarse = $state(false);
  const mode = $derived<AnswerMode>(a?.mode ?? (kind === 'draw' || (kind === 'calc' && (coarse || inkPrefs.penSeen)) ? 'write' : 'type'));
  const overOn = $derived(a?.ink ? !!a.ink.over : startOver);
  const stage = $derived(solve.busy[id]);
  const busy = $derived(!!stage);
  const STAGE = { prep: 'Getting it ready', read: 'Kernel is reading', write: 'Writing feedback' } as const;
  /* seconds since marking started, so a slow model is visibly working rather than stuck */
  let secs = $state(0);
  $effect(() => {
    if (!busy) return;
    secs = 0;
    const t = setInterval(() => secs++, 1000);
    return () => clearInterval(t);
  });
  const err = $derived(solve.errors[id] ?? '');
  const res = $derived(a?.result);
  const old = $derived(stale(a));
  const has = $derived(answered(a, kind));
  const otherToo = $derived(!isMcq && !!a && (mode === 'type' ? !!a.ink?.strokes.length : !!a.text?.trim()));

  let selfOpen = $state(false);
  let selfScore = $state(0);
  let ctl: AbortController | null = null;

  // switching between typing and writing changes how it's shown, not the answer: no new revision
  function setMode(m: AnswerMode) { answerFor(id).mode = m; save(); }
  function pickLetter(l: Letter) { edited(id, (x) => { x.pick = x.pick === l ? undefined : l; }); }
  function onText(e: Event) {
    const t = e.currentTarget as HTMLTextAreaElement;
    edited(id, (x) => { x.text = t.value; });
    fit(t);
  }
  function fit(t: HTMLTextAreaElement) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; }
  function onInk(ink: Ink) { edited(id, (x) => { x.ink = ink; }); }

  const SYMBOLS = ['²', '³', '⁻¹', '×', '÷', '±', '√', 'π', '°', 'Ω', 'μ', 'λ', 'θ', 'Δ', 'Σ', '→', '⇌', '≈', '≤', '≥', '∝', '½'];
  let box: HTMLTextAreaElement | undefined = $state();
  function insert(sym: string) {
    if (!box) return;
    const [s, e] = [box.selectionStart ?? box.value.length, box.selectionEnd ?? box.value.length];
    box.setRangeText(sym, s, e, 'end');
    box.focus();
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }

  async function check() {
    if (busy) { ctl?.abort(); return; }
    if (isMcq && answer) { await checkParts([info]); return; }
    ctl = new AbortController();
    try { await checkParts([info], ctl.signal); } catch { /* the error is shown from solve.errors */ } finally { ctl = null; }
  }
  function openSelf() { selfOpen = !selfOpen; selfScore = res?.by === 'self' ? res.got : 0; }
  function saveSelf() { setResult(id, { got: selfScore, max: marks, by: 'self' }); selfOpen = false; }

  async function discuss() {
    const k = await import('../../lib/kernel/store.svelte');
    const { inkPicture } = await import('../../lib/papers/ink');
    const pic = a?.ink?.strokes.length ? await inkPicture(a.ink, a.ink.over ? over : []) : null;
    const lines = [`Here is my answer to ${label}.`];
    if (isMcq && a?.pick) lines.push(`I chose ${a.pick}.`);
    if (a?.text?.trim()) lines.push(`My typed answer:\n${a.text.trim()}`);
    if (pic) lines.push('My handwritten working is in the attached picture.');
    if (res && !old) lines.push(`It was marked ${res.got}/${res.max}${res.by === 'kernel' && res.feedback ? ` with this feedback: ${res.feedback}` : ''}.`);
    lines.push(res && res.got < res.max ? 'Help me understand what I missed and how to get full marks.' : 'Go through it with me: is my method right, and how could I make it better?');
    k.askAbout(ctx);
    await k.send(lines.join('\n\n'), pic);
  }
  async function settings() { (await import('../../lib/kernel/store.svelte')).openKernel('settings'); }

  /* Kernel's feedback is Markdown with LaTeX: the renderer (KaTeX, marked) loads only once there is some to show. */
  let render = $state<((s: string) => string) | null>(null);
  $effect(() => {
    if (solve.on && res?.feedback && !render) import('../../lib/kernel/render').then((m) => (render = m.renderKernel), () => {});
  });

  /* While the student writes on the question, the pad shows the question's crops: hide the printed copy above it. */
  $effect(() => {
    root?.closest('.part')?.classList.toggle('inking', solve.on && !isMcq && mode === 'write' && overOn);
  });

  onMount(() => {
    initSolve(paper);
    loadInkPrefs();
    coarse = matchMedia('(pointer: coarse)').matches;
    parts.set(id, info);
    return () => { parts.delete(id); };
  });

  const scoreClass = (got: number, max: number) => (got >= max ? 'full' : got > 0 ? 'some' : 'none');
</script>

<div class="pa" bind:this={root}>
  {#if solve.on}
    <div class="pa-box" class:done={res && !old}>
      <div class="pa-head">
        <span class="pa-title">Your answer <small>{label} · {marks} mark{marks === 1 ? '' : 's'}</small></span>
        {#if !isMcq}
          <div class="pa-mode" role="group" aria-label="Answer by">
            <button type="button" aria-pressed={mode === 'type'} onclick={() => setMode('type')}>Type</button>
            <button type="button" aria-pressed={mode === 'write'} onclick={() => setMode('write')}>Write</button>
          </div>
        {/if}
      </div>

      {#if isMcq}
        <div class="pa-mcq" role="radiogroup" aria-label={`Answer to ${label}`}>
          {#each ['A', 'B', 'C', 'D'] as l (l)}
            {@const right = res && !old && answer && l === answer}
            {@const wrong = res && !old && a?.pick === l && l !== answer}
            <button type="button" role="radio" aria-checked={a?.pick === l} class:right class:wrong onclick={() => pickLetter(l as Letter)}>{l}</button>
          {/each}
        </div>
      {:else if mode === 'type'}
        <textarea bind:this={box} class="pa-text" rows={Math.min(8, 2 + marks)} value={a?.text ?? ''} oninput={onText}
          placeholder={kind === 'calc' ? 'Show your working, then your answer with its unit…' : 'Write your answer…'}
          aria-label={`Answer to ${label}`} spellcheck="true" {@attach (t) => { fit(t); }}></textarea>
        <div class="pa-syms" aria-label="Insert a symbol">
          {#each SYMBOLS as sym (sym)}<button type="button" onmousedown={(e) => e.preventDefault()} onclick={() => insert(sym)}>{sym}</button>{/each}
        </div>
      {:else}
        {#key solve.answers}
          <InkPad ink={a?.ink ? $state.snapshot(a.ink) : undefined} {over} refs={ctx.qp} {label} {startOver}
            height={Math.min(1400, 300 + marks * 90)} onchange={onInk} />
        {/key}
      {/if}
      {#if otherToo}
        <p class="pa-hint">You also have {mode === 'type' ? 'handwritten working' : 'a typed answer'} for this part; Kernel marks both.</p>
      {/if}

      <div class="pa-actions">
        {#if isMcq && answer}
          <button type="button" class="btn" disabled={!has} onclick={check}>Check</button>
        {:else}
          <button type="button" class="btn primary" disabled={!has && !busy} onclick={check} aria-busy={busy}>
            {#if busy}<span class="pa-spin" aria-hidden="true"></span>{STAGE[stage!]}… {secs}s · Stop{:else}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" /></svg>{res?.by === 'kernel' ? 'Mark again' : 'Check with Kernel'}{/if}
          </button>
          {#if ctx.ms.length && !isMcq}
            <button type="button" class="btn" aria-expanded={selfOpen} onclick={openSelf}>Mark it myself</button>
          {/if}
        {/if}
        {#if has || res}
          <button type="button" class="btn pa-discuss" onclick={discuss}>Discuss with Kernel</button>
        {/if}
      </div>

      {#if err}
        <p class="pa-err" role="alert">{err}
          {#if /sign in|key|allowance|Puter|Gemini/i.test(err)}<button type="button" class="linkish" onclick={settings}>Kernel settings</button>{/if}</p>
      {/if}

      {#if selfOpen}
        <div class="pa-self">
          <p class="pa-cap">Mark scheme</p>
          {#each ctx.ms as src (src)}<img class="crop" {src} alt={`Mark scheme for ${label}`} loading="lazy" />{/each}
          <div class="pa-score">
            <span>Your mark</span>
            <button type="button" class="btn" disabled={selfScore <= 0} onclick={() => selfScore--} aria-label="One mark less">−</button>
            <b aria-live="polite">{selfScore} / {marks}</b>
            <button type="button" class="btn" disabled={selfScore >= marks} onclick={() => selfScore++} aria-label="One mark more">+</button>
            <button type="button" class="btn primary" onclick={saveSelf}>Save</button>
          </div>
        </div>
      {/if}

      {#if res}
        <div class="pa-result" class:old>
          <span class={`pa-pill ${scoreClass(res.got, res.max)}`}>{res.got}/{res.max}</span>
          <span class="pa-by">{res.by === 'auto' ? (res.got ? 'Correct' : `Not quite: the answer is ${answer}`) : res.by === 'self' ? 'Your own mark' : res.noMs ? "Kernel's mark (no official mark scheme yet)" : "Kernel's mark"}</span>
          {#if old}<span class="pa-old">You've changed your answer since: check again.</span>{/if}
        </div>
        {#if res.feedback}
          <div class="pa-fb kx-md">
            {#if render}{@html render(res.feedback)}{:else}<p>{res.feedback}</p>{/if}
          </div>
        {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .pa:empty { display: none; }
  .pa-box { margin: 10px 0 6px; padding: 12px; border-radius: var(--r-md, 12px); border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--rim));
    background: color-mix(in srgb, var(--accent) 4%, transparent); display: flex; flex-direction: column; gap: 8px; }
  .pa-box.done { border-color: var(--rim); }
  .pa-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .pa-title { font-weight: 700; font-size: 14px; }
  .pa-title small { margin-left: 6px; font: 600 11.5px/1 var(--f-mono); color: var(--muted); }
  .pa-mode { margin-left: auto; display: inline-flex; padding: 2px; border-radius: 999px; background: color-mix(in srgb, var(--ink) 6%, transparent); }
  .pa-mode button { border: 0; background: none; padding: 5px 14px; border-radius: 999px; font: 600 12.5px/1 var(--f-body); color: var(--muted); cursor: pointer; }
  .pa-mode button[aria-pressed="true"] { background: var(--raised); color: var(--ink); box-shadow: 0 1px 3px rgba(0,0,0,.12); }

  .pa-mcq { display: flex; gap: 8px; flex-wrap: wrap; }
  .pa-mcq button { width: 46px; height: 46px; border-radius: 50%; border: 1.5px solid var(--rim); background: var(--raised); color: var(--ink);
    font: 700 16px/1 var(--f-display); cursor: pointer; transition: transform .15s var(--spring, ease), background-color .15s; }
  .pa-mcq button:hover { border-color: var(--accent); }
  .pa-mcq button:active { transform: scale(.94); }
  .pa-mcq button[aria-checked="true"] { background: var(--accent); border-color: transparent; color: var(--accent-ink); }
  .pa-mcq button.right { background: var(--good); border-color: transparent; color: #fff; }
  .pa-mcq button.wrong { background: var(--bad); border-color: transparent; color: #fff; }

  .pa-text { width: 100%; min-height: 72px; resize: vertical; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--rim);
    background: var(--raised); color: var(--ink); font: 500 15px/1.5 var(--f-body); }
  .pa-text:focus { outline: 2px solid color-mix(in srgb, var(--accent) 60%, transparent); outline-offset: 0; border-color: transparent; }
  .pa-syms { display: flex; flex-wrap: wrap; gap: 4px; }
  .pa-syms button { min-width: 30px; height: 28px; padding: 0 6px; border-radius: 7px; border: 1px solid var(--rim); background: var(--raised);
    color: var(--ink); font: 500 14px/1 var(--f-body); cursor: pointer; }
  .pa-syms button:hover { border-color: var(--accent); color: var(--accent); }
  .pa-hint { margin: 0; font-size: 12.5px; color: var(--muted); }

  .pa-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .pa-discuss { margin-left: auto; }
  .pa-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: pa-spin .8s linear infinite; }
  @keyframes pa-spin { to { transform: rotate(360deg); } }
  .pa-err { margin: 0; font-size: 13px; color: var(--bad); display: flex; gap: 8px; flex-wrap: wrap; align-items: baseline; }

  .pa-self { display: flex; flex-direction: column; gap: 6px; padding-top: 6px; border-top: 1px dashed var(--line); }
  .pa-cap { margin: 0; font: 600 12px/1.3 var(--f-mono); color: var(--muted); }
  .pa-score { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 14px; }
  .pa-score b { min-width: 4ch; text-align: center; font-family: var(--f-mono); }

  .pa-result { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 6px; border-top: 1px dashed var(--line); }
  .pa-result.old { opacity: .7; }
  .pa-pill { padding: 5px 11px; border-radius: 999px; font: 700 14px/1 var(--f-mono); color: #fff; background: var(--muted); }
  .pa-pill.full { background: var(--good); }
  .pa-pill.some { background: var(--amph); }
  .pa-pill.none { background: var(--bad); }
  .pa-by { font-size: 13.5px; font-weight: 600; }
  .pa-old { font-size: 12.5px; color: var(--amph); }
  .pa-fb { font-size: 14px; }

  /* the printed copy of a part the student is writing on (the pad shows it under the ink) */
  :global(.part.inking > img.crop) { display: none; }
  @media print { .pa { display: none !important; } }
</style>
