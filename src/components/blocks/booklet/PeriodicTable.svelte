<script lang="ts">
  /* Pearson's Periodic Table, laid out as printed: hydrogen on its own above the d-block, both group numberings, the
     key, and in each box the relative atomic mass, symbol, name and proton number in that order. `show="en"` is the
     same table as the Data Booklet prints it for Pauling electronegativities. A search marks the elements it finds
     and leaves the table whole, since where an element sits is half of what the table says. Pressing one opens it
     larger above the table, for a phone or a narrow window. */
  import { ELEMENTS, type ElementItem } from '../../../data/databooklet';
  import { copyText } from '../../ui/copy-button';
  import { Button } from '../../ui/button';

  let { show = 'ar', needle = '', electronegativity = true }: {
    show?: 'ar' | 'en';
    needle?: string;
    /** may the enlarged box give the electronegativity? Not in Exam Mode for a paper without the Data Booklet */
    electronegativity?: boolean;
  } = $props();

  let picked = $state<ElementItem | null>(null);
  let copied = $state(false);
  const list = $derived(show === 'en' ? ELEMENTS.filter((e) => e.row < 7) : ELEMENTS);
  const hit = (e: ElementItem) => needle !== '' && (e.sym.toLowerCase() === needle || String(e.z) === needle || (needle.length > 2 && e.name.toLowerCase().includes(needle)));
  const found = $derived(list.filter(hit));
  const big = $derived(picked ?? (found.length === 1 ? found[0] : null));
  // on a narrow screen the one that was found may be off to the side: slide the table to it
  let scroller = $state<HTMLDivElement>();
  $effect(() => {
    const e = found.length && scroller?.querySelector<HTMLElement>('.hit');
    if (e && scroller) scroller.scrollLeft += e.getBoundingClientRect().left - scroller.getBoundingClientRect().left - (scroller.clientWidth - e.offsetWidth) / 2;
  });
  // rows: 1 the group numbers, 2–8 the periods, 9 a gap, 10 and 11 the lanthanides and actinides
  const line = (r: number) => (r > 7 ? r + 2 : r + 1);
  const MAIN = [[1, '1'], [2, '2'], [13, '3'], [14, '4'], [15, '5'], [16, '6'], [17, '7'], [18, '0 (8)']] as const;

  function copy(e: ElementItem) {
    void copyText(e.ar.replace(/[[\]]/g, ''));
    copied = true;
    setTimeout(() => (copied = false), 1100);
  }
</script>

{#if big && show === 'ar'}
  <div class="pt-big" aria-live="polite">
    <b>{big.sym}</b>
    <span><strong>{big.name}{big.row > 7 ? '' : `, ${big.col > 12 ? `Group ${big.col === 18 ? '0 (8)' : big.col - 10}` : big.col < 3 && big.z > 1 ? `Group ${big.col}` : `Period ${big.row}`}`}</strong>
      <small>proton number {big.z} · relative atomic mass {big.ar}{#if electronegativity && big.en} · electronegativity {big.en}{/if}</small></span>
    <Button size="sm" onclick={() => copy(big)}>{copied ? 'Copied' : `Copy ${big.ar}`}</Button>
  </div>
{/if}
<!-- svelte-ignore a11y_no_noninteractive_tabindex (it scrolls sideways, so the keyboard has to reach it) -->
<div class="pt-scroll" bind:this={scroller} role="region" aria-label={show === 'ar' ? 'The Periodic Table of Elements' : 'Pauling electronegativity index'} tabindex="0">
  <div class="pt" class:en={show === 'en'}>
    {#if show === 'ar'}
      {#each MAIN as [col, g]}<span class="pt-g" style:grid-column={col} style:grid-row={1}>{g}{#if col !== 18}<i>({col})</i>{:else}<i>(18)</i>{/if}</span>{/each}
      {#each { length: 10 } as _, i}<span class="pt-g low" style:grid-column={i + 3} style:grid-row={4}><i>({i + 3})</i></span>{/each}
      <div class="pt-key"><b>Key</b><span>relative atomic mass<strong>atomic symbol</strong>name<br />atomic (proton) number</span></div>
      <p class="pt-112">Elements with atomic numbers 112–116 have been reported but not fully authenticated</p>
      <span class="pt-ser" style:grid-row={10}>* Lanthanide series</span><span class="pt-ser" style:grid-row={11}>* Actinide series</span>
    {/if}
    {#each list as e (e.z)}
      {#if show === 'ar'}
        <button type="button" class="pt-el" class:hit={hit(e)} class:on={picked === e} style:grid-column={e.col} style:grid-row={line(e.row)}
          aria-label={`${e.name}, ${e.sym}, proton number ${e.z}, relative atomic mass ${e.ar}`} aria-pressed={picked === e} onclick={() => (picked = picked === e ? null : e)}>
          <span>{e.ar}</span><b>{e.sym}{e.z === 57 || e.z === 89 ? '*' : ''}</b><small class:long={e.name.length > 11}>{e.name.toLowerCase()}</small><span>{e.z}</span>
        </button>
      {:else}
        <span class="pt-el" class:hit={hit(e)} style:grid-column={e.col} style:grid-row={e.row}><b>{e.sym}</b><span>{e.en?.replace('.', '·') ?? ''}</span></span>
      {/if}
    {/each}
  </div>
</div>
