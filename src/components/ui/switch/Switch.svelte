<script lang="ts">
  /* Switch (design-system/ui/switch.md): a setting that is on or off and takes effect straight away. A <button
     role="switch">; with children it is a whole row (the words, then the track at the end), which is how the settings
     list uses it. onCheckedChange gets the new state; bind:checked works too. */
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Track from './Track.svelte';

  let { checked = $bindable(false), onCheckedChange, class: cls = '', children, ...rest }:
    Omit<HTMLButtonAttributes, 'class' | 'children' | 'role' | 'onclick'> & {
    checked?: boolean;
    onCheckedChange?: (on: boolean) => void;
    class?: string;
    children?: Snippet;
  } = $props();

  function flip() { checked = !checked; onCheckedChange?.(checked); }
</script>

<button type="button" role="switch" aria-checked={checked} class="ui-switch {cls}" onclick={flip} {...rest}>{@render children?.()}<Track on={checked} /></button>
