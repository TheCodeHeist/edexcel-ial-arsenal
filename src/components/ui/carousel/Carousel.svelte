<script lang="ts">
  /* Carousel (design-system/ui/carousel.md): a sideways row of pills or tabs that may outgrow its space. No scrollbar;
     the end with more beyond it fades and shows a round arrow, which glides the row on hover and pages it on a click
     (src/lib/ui/jumpCarousel.ts). Children are the row's items. With bare, the one child is the row itself and must
     carry the class car-list (a ToggleGroup that is also the carousel's list). keepFocus stops the arrows taking
     focus from a text box, for a row of buttons that type into one. */
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { carousel } from '../../../lib/ui/jumpCarousel';

  let { children, class: cls = '', listClass = '', noun = 'items', bare = false, keepFocus = false, newDesignPhoneLab = false, edgeBackground, list = $bindable(), ...rest }: HTMLAttributes<HTMLDivElement> & {
    children: Snippet;
    class?: string;
    listClass?: string;
    /** what the arrows move past: "Earlier units", "Later units" */
    noun?: string;
    bare?: boolean;
    keepFocus?: boolean;
    newDesignPhoneLab?: boolean;
    edgeBackground?: string;
    list?: HTMLDivElement;
  } = $props();

  const arrows = (track: HTMLElement) => {
    const c = carousel(track, { list: '.car-list', arrow: '.car-arrow', rtl: true });
    return () => c.destroy();
  };
  const hold = (e: MouseEvent) => { if (keepFocus) e.preventDefault(); };
</script>

<div class={['car-track', cls]} data-carousel-lab={newDesignPhoneLab ? '' : undefined} style:--carousel-edge-bg={edgeBackground} {@attach arrows}>
  <button type="button" class="car-arrow" data-dir="-1" aria-label={`Earlier ${noun}`} tabindex="-1" onmousedown={hold}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg></button>
  {#if bare}{@render children()}{:else}<div class={['car-list', listClass]} bind:this={list} {...rest}>{@render children()}</div>{/if}
  <button type="button" class="car-arrow" data-dir="1" aria-label={`Later ${noun}`} tabindex="-1" onmousedown={hold}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></button>
</div>
