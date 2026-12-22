<script lang="ts">
  /* One tab. Only the chosen one is in the tab order; the arrow keys move between them (Tabs.List). */
  import type { Snippet } from 'svelte';
  import { useTabs } from './context.svelte';

  let { value, class: cls = '', disabled = false, children }: { value: unknown; class?: string; disabled?: boolean; children: Snippet } = $props();
  const ctx = useTabs('Trigger');
  const on = $derived(ctx.value === value);
</script>

<button type="button" role="tab" class={cls || undefined} id={ctx.tabId(value)} aria-selected={on} tabindex={on ? 0 : -1}
  aria-controls={ctx.panels.has(value) ? ctx.panelId(value) : undefined} {disabled} onclick={() => ctx.select(value)}>{@render children()}</button>
