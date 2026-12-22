<script lang="ts">
  /* The equation panel under a typed answer (#42): a visual editor where typing x^2 or / makes a real power or
     fraction in place, with a maths keyboard on phones. "Put it in" hands back LaTeX, which the answer box puts
     between dollar signs at the cursor (or in place of the equation being edited). The editor itself (MathLive)
     loads only when this panel first opens; see lib/papers/mathfield.ts. */
  import { onMount } from 'svelte';
  import type { MathfieldElement } from 'mathlive';
  import { Skeleton } from '../ui/skeleton';

  let { latex = '', editing = false, label, ondone, oncancel }: {
    latex?: string; editing?: boolean; label: string; ondone: (latex: string) => void; oncancel: () => void;
  } = $props();

  let host: HTMLDivElement | undefined = $state();
  let mf: MathfieldElement | null = null;
  let lib: typeof import('../../lib/papers/mathfield') | null = null;
  let ready = $state(false);
  let failed = $state(false);

  function done() {
    if (!mf || !lib) return;
    const tex = lib.latexOf(mf);
    lib.hideKeyboard();
    if (tex) ondone(tex); else oncancel();
  }
  function cancel() { lib?.hideKeyboard(); oncancel(); }
  /* Escape anywhere in the panel (the field keeps focus while typing) closes it without changing the answer */
  function escapes(el: HTMLElement) {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); } };
    el.addEventListener('keydown', key);
    return () => el.removeEventListener('keydown', key);
  }

  let panel: HTMLDivElement | undefined = $state();
  onMount(() => {
    let gone = false;
    let unkeep = () => {};
    import('../../lib/papers/mathfield').then((m) => {
      if (gone || !host) return;
      lib = m;
      if (panel) unkeep = m.keepAbove(panel);
      // svelte-ignore state_referenced_locally
      mf = m.makeField(latex, label);
      // Enter (or the keyboard's return key) puts the equation in, as "Put it in" does
      mf.addEventListener('change', done);
      host.append(mf);
      ready = true;
      requestAnimationFrame(() => mf?.focus());
    }, () => { failed = true; });
    return () => { gone = true; unkeep(); lib?.hideKeyboard(); mf?.remove(); };
  });
</script>

<div class="eq" bind:this={panel} role="group" aria-label={editing ? 'Edit the equation' : 'Write an equation'} {@attach escapes}>
  <div class="eq-field" bind:this={host}>
    {#if failed}<p class="eq-msg" role="alert">The equation editor didn't load. Check your connection, or type the maths in the box instead.</p>
    {:else if !ready}<Skeleton h="44px" label="Loading the equation editor" />{/if}
  </div>
  <p class="eq-hint">Type <kbd>/</kbd> for a fraction, <kbd>^</kbd> for a power, <kbd>sqrt</kbd> for a root, <kbd>pi</kbd> or <kbd>theta</kbd> for Greek letters.</p>
  <div class="eq-actions">
    <button type="button" class="btn primary" disabled={!ready} onclick={done}>{editing ? 'Save the equation' : 'Put it in'}</button>
    <button type="button" class="btn" onclick={cancel}>Cancel</button>
  </div>
</div>

<style>
  .eq { display: flex; flex-direction: column; gap: 6px; padding: 10px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--accent) 40%, var(--rim));
    background: var(--raised); }
  .eq-field { min-height: 48px; }
  .eq-field :global(math-field) { display: block; width: 100%; min-height: 48px; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--rim);
    background: var(--raised); color: var(--ink); font-size: 22px;
    --caret-color: var(--accent); --selection-background-color: color-mix(in srgb, var(--accent) 25%, transparent);
    --selection-color: var(--ink); --contains-highlight-background-color: color-mix(in srgb, var(--accent) 8%, transparent);
    --placeholder-color: var(--muted); --primary: var(--accent); --smart-fence-color: var(--muted); }
  .eq-field :global(math-field:focus-within) { outline: 2px solid color-mix(in srgb, var(--accent) 60%, transparent); outline-offset: 0; border-color: transparent; }
  .eq-msg { margin: 0; padding: 12px 4px; font-size: 13px; color: var(--muted); }
  .eq-hint { margin: 0; font-size: 12.5px; color: var(--muted); }
  /* the hint is for a physical keyboard; on a touch screen the maths keys do its job and the room is needed */
  @media (pointer: coarse) { .eq-hint { display: none; } }
  .eq-hint kbd { font: 600 11.5px/1 var(--f-mono); padding: 2px 5px; border-radius: 5px; border: 1px solid var(--rim); }
  .eq-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  :global(:root[data-surface="phone"]) .eq-field :global(math-field) { font-size: 20px; }
</style>
