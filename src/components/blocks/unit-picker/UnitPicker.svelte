<script lang="ts" generics="U extends PickerUnit">
  /* Unit picker (design-system/ui/unit-picker.md): the sideways row of unit pills at the top of the papers, topics,
     resources, insights, bank and mock views. Each pill shows the unit's badge (or its short name) and code, and a
     count; the chosen ones are aria-pressed. It is a Carousel, so a row wider than the page gets arrows, never a
     scrollbar. before renders pills ahead of the units ("All units"); give them the class u-pill. */
  import type { Snippet } from 'svelte';
  import { Carousel } from '../../ui/carousel';
  import type { PickerUnit } from './types';

  let { units, pressed, onpick, count, noun, empty, label = 'Pick a unit', class: cls = '', before, rail = $bindable() }: {
    units: U[];
    /** is this unit chosen */
    pressed: (u: U) => boolean;
    onpick: (u: U) => void;
    /** the number on the pill; leave it out for none */
    count?: (u: U) => number | undefined;
    /** what the number counts, for screen readers: (n) => n === 1 ? 'paper' : 'papers' */
    noun?: (n: number) => string;
    /** greyed out: the unit has nothing in this view */
    empty?: (u: U) => boolean;
    label?: string;
    class?: string;
    before?: Snippet;
    rail?: HTMLDivElement;
  } = $props();
</script>

<Carousel class={['unit-track', cls].filter(Boolean).join(' ')} listClass="unit-rail" role="group" aria-label={label} noun="units" bind:list={rail}>
  {@render before?.()}
  {#each units as u (u.code)}
    {@const named = u.badge.length > 1}
    {@const n = count?.(u)}
    <button type="button" class="u-pill" class:named class:empty={empty?.(u)} aria-pressed={pressed(u)} title={`${u.code}: ${u.title}`} onclick={() => onpick(u)}>
      {#if named}{u.badge}<span class="sr-only"> ({u.code})</span>{:else}<span class="u-b">{u.badge}</span>{u.code}{/if}
      {#if n !== undefined}<span class="u-n">{n}{#if noun}<span class="sr-only"> {noun(n)}</span>{/if}</span>{/if}
    </button>
  {/each}
</Carousel>
