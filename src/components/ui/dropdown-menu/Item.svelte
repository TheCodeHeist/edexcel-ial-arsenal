<script lang="ts">
  /* One action in a menu. `onSelect` runs, then the menu closes (unless onSelect calls e.preventDefault()). Focus goes
     back to the menu's button, unless onSelect moved it somewhere on purpose. */
  import type { Snippet } from 'svelte';
  import { useMenu } from './context.svelte';

  let { onSelect, disabled = false, tone, label, class: cls = '', children }: {
    onSelect?: (e: MouseEvent) => void;
    disabled?: boolean;
    /** 'danger' for something that destroys: Delete, Clear */
    tone?: 'danger';
    /** the name for screen readers, when the item is only an icon */
    label?: string;
    class?: string;
    children: Snippet;
  } = $props();
  const ctx = useMenu('Item');
</script>

<button type="button" role="menuitem" class="ui-menu-item {cls}" tabindex="-1" data-tone={tone} aria-label={label}
  aria-disabled={disabled || undefined}
  onclick={(e) => { if (disabled) return; onSelect?.(e); if (!e.defaultPrevented) ctx.open = false; }}>{@render children()}</button>
