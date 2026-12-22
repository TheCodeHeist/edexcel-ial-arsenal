<script lang="ts">
  /* Native Select (design-system/ui/input.md): the browser's own <select>, drawn as our field with a chevron. It's the
     site's only select on purpose: on a phone it opens the phone's own picker, which no custom list beats. The options
     go inside, as <option>s. `class` is for the select's width or place. */
  import type { Snippet } from 'svelte';
  import type { HTMLSelectAttributes } from 'svelte/elements';
  import { fieldClass, type FieldSize } from '../input/variants';

  let { value = $bindable(), ref = $bindable(), size = 'md', class: cls = '', children, ...rest }:
    Omit<HTMLSelectAttributes, 'class' | 'size' | 'children'> & { size?: FieldSize; class?: string; ref?: HTMLSelectElement; children: Snippet } = $props();
</script>

<span class="ui-select {cls}"><select bind:this={ref} bind:value class={fieldClass({ size })} {...rest}>{@render children()}</select></span>
