<script lang="ts">
  /* SearchField (design-system/ui/input-group.md): the site's search box, an Input Group with a magnifier. The label
     is for screen readers (the placeholder shows an example); `after` adds something at the end (a count, a clear
     button). lg for a page's main search, sm inside a panel or window. */
  import type { Snippet } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import type { FieldSize } from '../input/variants';
  import Root from './Root.svelte';
  import Addon from './Addon.svelte';
  import Input from './Input.svelte';

  let { value = $bindable(''), ref = $bindable(), label, size = 'lg', class: cls = '', oninput, after, ...rest }:
    Omit<HTMLInputAttributes, 'class' | 'size' | 'oninput'> & {
    label: string;
    size?: FieldSize;
    class?: string;
    ref?: HTMLInputElement;
    /** called with the new text on every keystroke */
    oninput?: (v: string) => void;
    after?: Snippet;
  } = $props();
</script>

<Root as="label" {size} class="ui-search {cls}">
  <Addon><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg></Addon>
  <span class="sr-only">{label}</span>
  <Input type="search" autocomplete="off" bind:ref bind:value oninput={() => oninput?.(value)} {...rest} />
  {#if after}<Addon>{@render after()}</Addon>{/if}
</Root>
