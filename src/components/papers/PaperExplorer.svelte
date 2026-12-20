<script lang="ts">
  /* Browse a subject's papers without leaving the paper you're on: a panel of columns, unit → year → series,
     like a column file browser. It opens on the paper you're reading; picking a unit or a year fills the next
     column, and a series opens that paper. On a phone the columns become steps with a back button.
     Opened by its own button, or by anything that dispatches 'papers:browse' on window (the bottom bar). */
  import { onMount, tick } from 'svelte';

  interface PaperLink { slug: string; label: string; shown: number; total: number; current?: boolean }
  interface Year { year: string; papers: PaperLink[] }
  interface Unit { code: string; badge: string; title: string; years: Year[] }

  // base: where this subject's paper pages live (the redesigned pages pass /next/<subject>/papers)
  let { subject, subjectName, units, currentUnit, currentYear, currentLabel, base = `/papers/${subject}` }: {
    subject: string; subjectName: string; units: Unit[]; currentUnit: string; currentYear: string; currentLabel: string; base?: string;
  } = $props();

  let open = $state(false);
  let unitCode = $state('');
  let year = $state('');
  let step = $state<'unit' | 'year' | 'paper'>('paper');   // which column a phone shows
  let panel: HTMLElement | undefined = $state();
  let trigger: HTMLButtonElement | undefined = $state();

  const unit = $derived(units.find((u) => u.code === unitCode));
  const yearRow = $derived(unit?.years.find((y) => y.year === year));

  function reset() {
    unitCode = currentUnit; year = currentYear; step = 'paper';
  }
  async function show() {
    reset(); open = true;
    await tick();
    panel?.querySelector<HTMLElement>('[aria-current="page"], [aria-pressed="true"]')?.focus();
  }
  function close(refocus = true) {
    open = false;
    if (refocus) trigger?.focus();
  }
  function pickUnit(code: string) {
    unitCode = code;
    const u = units.find((x) => x.code === code);
    // keep the year when the unit has it (comparing the same series across units), else its newest
    year = u?.years.some((y) => y.year === year) ? year : (u?.years[0]?.year ?? '');
    step = 'year';
  }
  function pickYear(y: string) { year = y; step = 'paper'; }

  /* arrow keys move within a column, left/right between columns */
  function keys(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    const t = e.target as HTMLElement;
    const col = t.closest<HTMLElement>('.px-col');
    if (!col) return;
    const items = [...col.querySelectorAll<HTMLElement>('.px-item')];
    const i = items.indexOf(t);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      items[Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const cols = [...panel!.querySelectorAll<HTMLElement>('.px-col')];
      const next = cols[cols.indexOf(col) + (e.key === 'ArrowRight' ? 1 : -1)];
      if (next) {
        e.preventDefault();
        if (e.key === 'ArrowRight') t.click();
        tick().then(() => (next.querySelector<HTMLElement>('[aria-pressed="true"], [aria-current="page"]')
          ?? next.querySelector<HTMLElement>('.px-item'))?.focus());
      }
    }
  }

  onMount(() => {
    const onBrowse = () => { show(); trigger?.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    const onDoc = (e: PointerEvent) => {
      if (open && panel && !panel.contains(e.target as Node) && !trigger?.contains(e.target as Node)) close(false);
    };
    window.addEventListener('papers:browse', onBrowse);
    document.addEventListener('pointerdown', onDoc);
    return () => { window.removeEventListener('papers:browse', onBrowse); document.removeEventListener('pointerdown', onDoc); };
  });

  const href = (slug: string) => `${base}/${slug}/`;
  const count = (p: PaperLink) => p.shown === p.total ? `${p.total} q` : `${p.shown}/${p.total} q`;
</script>

<div class="px">
  <button type="button" class="btn px-trigger" bind:this={trigger} aria-expanded={open} aria-haspopup="true"
    onclick={() => (open ? close() : show())}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h6v14H3zM10 5h5v14h-5zM16 5h5v14h-5z" /></svg>
    <span>Browse papers</span><span class="px-now">{currentUnit} · {currentLabel}</span>
  </button>

  {#if open}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="px-panel panel" bind:this={panel} role="dialog" aria-label={`Browse ${subjectName} papers`} tabindex="-1" onkeydown={keys}
      data-step={step}>
      <div class="px-head">
        {#if step !== 'unit'}
          <button type="button" class="btn px-back" onclick={() => (step = step === 'paper' ? 'year' : 'unit')}>
            ← {step === 'paper' ? unit?.code : 'Units'}</button>
        {/if}
        <b class="px-title">{subjectName} papers</b>
        <a class="px-all" href={`${base}/`}>All by year</a>
        <button type="button" class="btn px-close" onclick={() => close()} aria-label="Close">✕</button>
      </div>
      <div class="px-cols">
        <div class="px-col px-units" role="group" aria-label="Unit">
          {#each units as u (u.code)}
            <button type="button" class="px-item" aria-pressed={u.code === unitCode} onclick={() => pickUnit(u.code)}>
              <span class="px-badge" class:wide={u.badge.length > 1}>{u.badge}</span>
              <span class="px-main"><span class="px-code">{u.code}</span><span class="px-name">{u.title}</span></span>
              <span class="px-chev" aria-hidden="true">›</span>
            </button>
          {/each}
        </div>
        <div class="px-col px-years" role="group" aria-label="Year">
          {#each unit?.years ?? [] as y (y.year)}
            <button type="button" class="px-item" aria-pressed={y.year === year} onclick={() => pickYear(y.year)}>
              <span class="px-main"><span class="px-name">{y.year}</span></span>
              <span class="px-sub">{y.papers.length}</span>
              <span class="px-chev" aria-hidden="true">›</span>
            </button>
          {/each}
        </div>
        <div class="px-col px-papers" role="group" aria-label="Paper">
          {#each yearRow?.papers ?? [] as p (p.slug)}
            <a class="px-item" href={href(p.slug)} aria-current={p.current ? 'page' : undefined}>
              <span class="px-main"><span class="px-name">{p.label}</span><span class="px-code">{unit?.code} · {year}</span></span>
              <span class="px-sub">{count(p)}</span>
            </a>
          {/each}
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .px { position: relative; }
  .px-trigger { gap: 8px; }
  .px-trigger svg { width: 16px; height: 16px; flex: none; }
  .px-now { font: 600 11.5px/1 var(--f-mono); color: var(--muted); }
  .px-panel { position: absolute; z-index: var(--z-chrome); top: calc(100% + 6px); right: 0; width: min(720px, calc(100vw - 32px));
    padding: 10px; border-radius: var(--r-lg); box-shadow: var(--shadow-lg, 0 18px 50px rgba(0,0,0,.25)); }
  .px-head { display: flex; align-items: center; gap: 8px; padding: 2px 4px 8px; }
  .px-title { font-size: 14px; }
  .px-all { margin-left: auto; font-size: 13px; font-weight: 600; color: var(--accent); text-decoration: none; }
  .px-all:hover { text-decoration: underline; }
  .px-close { padding: 4px 9px; min-height: 0; }
  .px-back { display: none; padding: 4px 10px; min-height: 0; font-size: 12.5px; }
  .px-cols { display: grid; grid-template-columns: 1.5fr .8fr 1fr; gap: 6px; height: min(400px, 60vh); }
  .px-col { overflow-y: auto; display: flex; flex-direction: column; gap: 2px; padding: 4px;
    border-radius: var(--r-md, 12px); background: color-mix(in srgb, var(--ink) 3%, transparent); overscroll-behavior: contain; }
  .px-item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 0; border-radius: var(--r-sm, 8px);
    background: none; color: var(--ink); font: inherit; text-align: left; text-decoration: none; cursor: pointer; }
  .px-item:hover { background: var(--accent-soft); }
  .px-item:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  .px-item[aria-pressed="true"] { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); }
  .px-item[aria-current="page"] { background: var(--accent); color: var(--solid, #fff); }
  .px-item[aria-current="page"] .px-code, .px-item[aria-current="page"] .px-sub { color: inherit; opacity: .85; }
  .px-main { display: flex; flex-direction: column; min-width: 0; flex: 1; }
  .px-code { font: 600 10.5px/1.3 var(--f-mono); letter-spacing: .06em; color: var(--muted); }
  .px-name { font-size: 13.5px; font-weight: 600; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; }
  .px-units .px-name { white-space: nowrap; }
  .px-sub { font: 600 11px/1 var(--f-mono); color: var(--muted); flex: none; }
  .px-chev { flex: none; opacity: .45; font-size: 16px; }
  .px-badge { flex: none; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center;
    font: 700 13px/1 var(--f-display); color: var(--hue, var(--accent)); background: color-mix(in srgb, var(--hue, var(--accent)) 13%, transparent); }
  .px-badge.wide { font-size: 10px; letter-spacing: -.02em; }

  /* narrow (a phone, or a narrow window): the panel opens in the page under the button, one column at a time */
  @media (max-width: 640px) {
    .px { flex: 1 1 100%; }
    .px-trigger { width: 100%; justify-content: center; }
    .px-panel { position: static; width: auto; margin-top: 8px; }
    .px-cols { grid-template-columns: 1fr; height: min(420px, 62vh); }
    .px-back { display: inline-flex; }
    [data-step="unit"] .px-years, [data-step="unit"] .px-papers,
    [data-step="year"] .px-units, [data-step="year"] .px-papers,
    [data-step="paper"] .px-units, [data-step="paper"] .px-years { display: none; }
    .px-now { display: none; }
  }
  :global(:root[data-surface="phone"]) .px { flex: 1 1 100%; }
  :global(:root[data-surface="phone"]) .px-trigger { width: 100%; justify-content: center; min-height: 42px; }
  :global(:root[data-surface="phone"]) .px-panel { position: static; width: auto; margin-top: 8px; }
  :global(:root[data-surface="phone"]) .px-cols { grid-template-columns: 1fr; height: min(420px, 62vh); }
  :global(:root[data-surface="phone"]) .px-back { display: inline-flex; }
  :global(:root[data-surface="phone"]) [data-step="unit"] .px-years,
  :global(:root[data-surface="phone"]) [data-step="unit"] .px-papers,
  :global(:root[data-surface="phone"]) [data-step="year"] .px-units,
  :global(:root[data-surface="phone"]) [data-step="year"] .px-papers,
  :global(:root[data-surface="phone"]) [data-step="paper"] .px-units,
  :global(:root[data-surface="phone"]) [data-step="paper"] .px-years { display: none; }
  :global(:root[data-surface="phone"]) .px-item { min-height: 44px; }
</style>
