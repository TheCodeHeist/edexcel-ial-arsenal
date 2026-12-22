<script lang="ts">
  /* A subject's tools with its units as the filter (the redesigned subject page, /next/<subject>/). The old page
     listed every tool, then a unit map that listed the same tools again as chips; here the units are a row of pills
     above the one grid, so each tool shows once and a unit's full title and its past papers appear only when it's
     picked. The pick lives in the URL hash (#WCH14), so a unit can be linked to and survives a reload.
     When the pills outgrow the row (Maths has fourteen units) it becomes a carousel with arrows at both ends and no
     scrollbar, the same one the paper pages' question jumper uses (src/lib/ui/jumpCarousel.ts).
     A science unit's pill reads "4 WCH14"; a Maths unit's reads "FP2", since students know those units by badge.
     The grid is rendered on the server with every tool, so it still works before (or without) JavaScript. */
  import { onMount, tick } from 'svelte';
  import type { Tool } from '../data/tools';
  import type { Subject } from '../data/subjects';
  import ToolCard from './ToolCard.svelte';
  import { carousel } from '../lib/ui/jumpCarousel';
  import { cardClass } from './ui/card';
  import { emptyClass } from './ui/empty';

  let { subject, tools, papers }: { subject: Subject; tools: Tool[]; papers: Record<string, number> } = $props();

  let unit = $state('all');
  const shown = $derived(unit === 'all' ? tools : tools.filter((t) => t.units.includes(unit)));
  const picked = $derived(subject.units.find((u) => u.code === unit));
  const count = (code: string) => tools.filter((t) => t.units.includes(code)).length;

  let rail = $state<HTMLDivElement>();
  const arrows = (track: HTMLElement) => {
    const c = carousel(track, { list: '.car-list', arrow: '.car-arrow' });
    return () => c.destroy();
  };

  onMount(() => {
    const fromHash = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      unit = subject.units.some((u) => u.code === h) ? h : 'all';
    };
    fromHash();
    // A unit linked by hash may sit past the edge of the row, so the row scrolls sideways to centre its pill (by hand:
    // scrollIntoView could also scroll the page itself).
    tick().then(() => {
      const on = rail?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (rail && on) rail.scrollLeft = on.offsetLeft - (rail.clientWidth - on.offsetWidth) / 2;
    });
    addEventListener('hashchange', fromHash);
    return () => removeEventListener('hashchange', fromHash);
  });

  // Picking the unit that's already picked goes back to every unit. replaceState, so Back leaves the page as usual.
  function pick(code: string) {
    unit = unit === code ? 'all' : code;
    history.replaceState(history.state, '', unit === 'all' ? location.pathname + location.search : `#${unit}`);
  }
</script>

{#snippet arrow(dir: number)}
  <button type="button" class="car-arrow" data-dir={dir} aria-label={dir < 0 ? 'Earlier units' : 'Later units'} tabindex="-1">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={dir < 0 ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} /></svg>
  </button>
{/snippet}

<div class="car-track unit-track" {@attach arrows}>
{@render arrow(-1)}
<div class="unit-rail car-list" role="group" aria-label="Show tools for one unit" bind:this={rail}>
  <button type="button" class="u-pill" aria-pressed={unit === 'all'} onclick={() => pick('all')}>
    All units <span class="u-n">{tools.length}</span>
  </button>
  {#each subject.units as u (u.code)}
    {@const n = count(u.code)}
    {@const named = u.badge.length > 1}
    <button type="button" class="u-pill" class:empty={!n} class:named aria-pressed={unit === u.code} title={`${u.code}: ${u.title}`} onclick={() => pick(u.code)}>
      {#if named}{u.badge}<span class="sr-only"> ({u.code})</span>{:else}<span class="u-b">{u.badge}</span>{u.code}{/if}
      {#if n}<span class="u-n">{n}<span class="sr-only"> {n === 1 ? 'tool' : 'tools'}</span></span>{/if}
    </button>
  {/each}
</div>
{@render arrow(1)}
</div>

{#if picked}
  {#key picked.code}
    <div class="u-detail">
      <div>
        <span class="u-code">{picked.code}{#if picked.practical}<em>Practical</em>{/if}</span>
        <h3>{picked.title}</h3>
      </div>
      {#if papers[picked.code]}
        <a class="u-papers" href={`/next/${subject.id}/papers/#${picked.code}`}>{papers[picked.code]} past papers <span aria-hidden="true">→</span></a>
      {/if}
    </div>
  {/key}
{/if}

{#if shown.length}
  <div class="tools">
    {#each shown as tool, i (tool.slug)}<ToolCard {tool} {i} />{/each}
  </div>
{:else}
  <div class={emptyClass()}>
    <h3>No tool covers {picked?.code} yet</h3>
    <p>{papers[unit] ? 'Its past papers are ready to practise in the meantime.' : 'Tools for it are on the way.'}</p>
  </div>
{/if}
