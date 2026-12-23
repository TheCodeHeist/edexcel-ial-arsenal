<script lang="ts">
  /* Carousel (design-system/ui/carousel.md): a sideways row of pills or tabs that may outgrow its space. No scrollbar;
     a round arrow and fade mark the overflowing edge, or a flat chevron on New Design phone lab options. The arrow
     glides on hover and pages it on click (src/lib/ui/jumpCarousel.ts). Children are the row's items. With bare, the one child is the row itself and must
     carry the class car-list (a ToggleGroup that is also the carousel's list). keepFocus stops the arrows taking
     focus from a text box, for a row of buttons that type into one. */
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { carousel } from '../../../lib/ui/jumpCarousel';
  import { Icon } from '../icon';

  let { children, class: cls = '', listClass = '', noun = 'items', bare = false, keepFocus = false, newDesignPhoneLab = false, list = $bindable(), ...rest }: HTMLAttributes<HTMLDivElement> & {
    children: Snippet;
    class?: string;
    listClass?: string;
    /** what the arrows move past: "Earlier units", "Later units" */
    noun?: string;
    bare?: boolean;
    keepFocus?: boolean;
    /** Apply the flat option-strip treatment only to New Design phones in labs. */
    newDesignPhoneLab?: boolean;
    list?: HTMLDivElement;
  } = $props();

  const arrows = (track: HTMLElement) => {
    const c = carousel(track, { list: '.car-list', arrow: '.car-arrow', rtl: true });
    return () => c.destroy();
  };
  const hold = (e: MouseEvent) => { if (keepFocus) e.preventDefault(); };
</script>

<div class={['car-track', cls]} data-carousel-lab={newDesignPhoneLab ? '' : undefined} {@attach arrows}>
  <button type="button" class="car-arrow" data-dir="-1" aria-label={`Earlier ${noun}`} tabindex="-1" onmousedown={hold}><Icon name="chevron-left" bare /></button>
  {#if bare}{@render children()}{:else}<div class={['car-list', listClass]} bind:this={list} {...rest}>{@render children()}</div>{/if}
  <button type="button" class="car-arrow" data-dir="1" aria-label={`Later ${noun}`} tabindex="-1" onmousedown={hold}><Icon name="chevron-right" bare /></button>
</div>
