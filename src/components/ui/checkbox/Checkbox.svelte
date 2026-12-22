<script lang="ts">
  /* Checkbox (design-system/ui/checkbox.md): one thing on or off, with its words beside it. A real <input
     type="checkbox"> drawn from our tokens, so forms, `required` and the keyboard work as the browser makes them.
     The words are the label: clicking them ticks the box. Other attributes go to the input. */
  import type { Snippet } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';

  let { checked = $bindable(false), ref = $bindable(), class: cls = '', children, ...rest }:
    Omit<HTMLInputAttributes, 'type' | 'class' | 'children'> & { class?: string; ref?: HTMLInputElement; children?: Snippet } = $props();
</script>

<label class="ui-check {cls}"><input type="checkbox" class="ui-checkbox" bind:this={ref} bind:checked {...rest} />{#if children}<span>{@render children()}</span>{/if}</label>
