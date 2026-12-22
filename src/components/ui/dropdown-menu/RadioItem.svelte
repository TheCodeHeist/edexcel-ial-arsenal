<script lang="ts">
  /* One of a set of choices where one is chosen: "How should Kernel help?", the pen's shape. The chosen one shows a
     tick and is where focus starts when the menu opens. Choosing closes the menu. */
  import type { Snippet } from 'svelte';
  import { useMenu } from './context.svelte';

  let { checked = false, onSelect, label, class: cls = '', children }: {
    checked?: boolean;
    onSelect?: (e: MouseEvent) => void;
    /** the name for screen readers, when the item is only an icon */
    label?: string;
    class?: string;
    children: Snippet;
  } = $props();
  const ctx = useMenu('RadioItem');
</script>

<button type="button" role="menuitemradio" class="ui-menu-item {cls}" tabindex="-1" aria-checked={checked} aria-label={label}
  onclick={(e) => { onSelect?.(e); if (!e.defaultPrevented) ctx.open = false; }}>
  {@render children()}
  <svg class="ui-menu-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
</button>
