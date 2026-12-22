<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { isReducedMotion } from '../../lib/perf';

  let { label, children, pickerClass = '', edgeBackground }: { label: string; children: Snippet; pickerClass?: string; edgeBackground?: string } = $props();
  let shell = $state<HTMLDivElement>(), strip = $state<HTMLDivElement>();
  let back = $state<HTMLButtonElement>(), forward = $state<HTMLButtonElement>();
  let overflow = $state(false), canBack = $state(false), canForward = $state(false);
  const epsilon = 2;
  let keyboardTurn = false;
  let rtl = $state(false);

  function updateEdges() {
    if (!shell || !strip || !strip.clientWidth || getComputedStyle(shell).display === 'contents') {
      overflow = canBack = canForward = false;
      return;
    }
    rtl = getComputedStyle(strip).direction === 'rtl';
    // Overlay buttons never consume scrollable width.
    const max = Math.max(0, strip.scrollWidth - strip.clientWidth);
    const position = Math.min(max, Math.max(0, strip.scrollLeft * (rtl ? -1 : 1)));
    overflow = max > epsilon;
    canBack = overflow && position > epsilon;
    canForward = overflow && max - position > epsilon;
    // A keyboard user who advances to an end can immediately reverse direction.
    if (keyboardTurn && !canForward && canBack && document.activeElement === forward) void tick().then(() => back?.focus({ preventScroll: true }));
    if (keyboardTurn && !canBack && canForward && document.activeElement === back) void tick().then(() => forward?.focus({ preventScroll: true }));
  }

  function turn(direction: -1 | 1, event: MouseEvent) {
    if (!strip) return;
    keyboardTurn = event.detail === 0;
    const max = Math.max(0, strip.scrollWidth - strip.clientWidth);
    const current = Math.min(max, Math.max(0, strip.scrollLeft * (rtl ? -1 : 1)));
    const target = Math.min(max, Math.max(0, current + direction * Math.max(64, strip.clientWidth * .64)));
    strip.scrollTo({ left: (rtl ? -1 : 1) * (target <= epsilon ? 0 : max - target <= epsilon ? max : target), behavior: isReducedMotion() ? 'instant' : 'smooth' });
  }

  $effect(() => {
    if (!shell || !strip) return;
    const parent = shell, viewport = strip;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateEdges);
    };
    const observer = new ResizeObserver(schedule);
    const observeChoices = () => {
      observer.disconnect();
      observer.observe(parent);
      observer.observe(viewport);
      for (const child of viewport.children) observer.observe(child);
      schedule();
    };
    const mode = new MutationObserver(schedule);
    mode.observe(document.documentElement, { attributes: true, attributeFilter: ['data-surface', 'data-lab-ui', 'dir'] });
    const choices = new MutationObserver(observeChoices);
    choices.observe(viewport, { childList: true, subtree: true, characterData: true });
    viewport.addEventListener('scroll', schedule, { passive: true });
    observeChoices();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      mode.disconnect();
      choices.disconnect();
      viewport.removeEventListener('scroll', schedule);
    };
  });
</script>

<div class="option-strip" bind:this={shell} style:--option-strip-backdrop={edgeBackground}>
  {#if overflow}
    <button class="edge edge-before" type="button" class:unavailable={!canBack} disabled={!canBack}
      aria-label={`Scroll ${rtl ? 'right' : 'left'}: ${label}`} bind:this={back} onclick={(e) => turn(-1, e)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m15 5-7 7 7 7" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
  {/if}
  <div class="strip {pickerClass}" role="group" aria-label={label} bind:this={strip}>
    {@render children()}
  </div>
  {#if overflow}
    <button class="edge edge-after" type="button" class:unavailable={!canForward} disabled={!canForward}
      aria-label={`Scroll ${rtl ? 'left' : 'right'}: ${label}`} bind:this={forward} onclick={(e) => turn(1, e)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 5 7 7-7 7" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
  {/if}
</div>

<style>
  .option-strip { display: contents; }
  :global(:root[data-surface="phone"][data-lab-ui="flat"] body.sim) .option-strip {
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
    min-width: 0;
  }
  :global(:root[data-surface="phone"][data-lab-ui="flat"] body.sim) .option-strip > .strip {
    margin: 0;
    min-width: 0;
    display:flex;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;
    scroll-snap-type: none;
    overscroll-behavior-x: none;
    justify-content: flex-start;
    align-items:center;gap:6px;padding-block:0 2px;min-height:40px;
  }
  /* Shared chip visuals only for real option strips on New Beta phones.
     Feedback colors and non-option toolbar buttons keep their meaning. */
  :global(:root[data-surface="phone"][data-lab-ui="flat"] body.sim) .option-strip > .strip > :global(:is(button.chip,button.fchip):not(.right,.wrong)) {
    display:inline-flex;align-items:center;gap:6px;font:600 11.5px/1 var(--f-mono);
    min-height:38px;padding:5px 8px;border-radius:var(--r-sm);border:1px solid transparent;
    white-space:nowrap;background:color-mix(in srgb,var(--ink) 6%,transparent);color:var(--ink);box-shadow:none;
  }
  :global(:root[data-surface="phone"][data-lab-ui="flat"] body.sim) .option-strip > .strip > :global(:is(button.chip,button.fchip)[aria-pressed="true"]:not(.right,.wrong)) {
    background:var(--accent);color:var(--accent-ink);border-color:transparent;
  }
  :global(:root[data-surface="phone"][data-lab-ui="flat"] body.sim) .option-strip > .strip::-webkit-scrollbar { display:none; }
  :global(:root[data-surface="phone"][data-lab-ui="flat"] body.sim) .option-strip > .strip > :global(*) { flex:none; }
  .edge {
    position: absolute; z-index: var(--z-bar); inset-block-start: 50%; transform: translateY(-50%);
    width: 44px; height: 100%; min-height: 0;
    display: grid; place-items: center;
    border: 0; padding: 0; border-radius: 0;
    background: transparent; color: var(--ink); cursor: pointer;
  }
  .edge-before { inset-inline-start: 0; justify-items: start; }
  .edge-after { inset-inline-end: 0; justify-items: end; }
  .edge::before {
    content: "";
    position: absolute;
    inset-block: 0;
    width: 24px;
    background: var(--option-strip-backdrop,var(--bg));
    pointer-events: none;
  }
  .edge-before::before { inset-inline-start: 0; }
  .edge-after::before { inset-inline-end: 0; }
  .edge svg {
    position: relative;
    box-sizing: content-box;
    padding: 4px;
    background: transparent;
    box-shadow: none;
  }
  .edge:dir(rtl) svg { scale: -1 1; }
  .edge:active svg { color: var(--accent); }
  .edge.unavailable { visibility: hidden; }
</style>
