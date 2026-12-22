<script lang="ts">
  /* A tab's panel: shown only while its tab is chosen, named by its tab for screen readers. */
  import type { Snippet } from 'svelte';
  import { useTabs } from './context.svelte';

  let { value, class: cls = '', children }: { value: unknown; class?: string; children: Snippet } = $props();
  const ctx = useTabs('Content');
  $effect(() => { const v = value; ctx.panels.add(v); return () => ctx.panels.delete(v); });
</script>

{#if ctx.value === value}
  <div role="tabpanel" class={cls || undefined} id={ctx.panelId(value)} aria-labelledby={ctx.tabId(value)} tabindex="-1">{@render children()}</div>
{/if}
