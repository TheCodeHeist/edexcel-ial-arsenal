<script lang="ts" generics="T">
  /* Tabs (design-system/ui/tabs.md): views of one thing, one shown at a time (Insights: Overview, Topics, Repeats).
     Root holds which tab is chosen; <Tabs.List> draws the row, <Tabs.Trigger> each tab, and <Tabs.Content> a panel
     (optional: a feature that shows its views with {#if} can leave it out). */
  import { SvelteSet } from 'svelte/reactivity';
  import type { Snippet } from 'svelte';
  import { setTabs } from './context.svelte';

  let { value = $bindable(), onValueChange, children }: {
    value: T;
    onValueChange?: (v: T) => void;
    children: Snippet;
  } = $props();

  const id = $props.id();
  const slug = (v: unknown) => String(v).replace(/[^\w-]/g, '_');
  const panels = new SvelteSet<unknown>();
  setTabs({
    get value() { return value; },
    select(v) { if (v === value) return; value = v as T; onValueChange?.(v as T); },
    tabId: (v) => `${id}-tab-${slug(v)}`,
    panelId: (v) => `${id}-panel-${slug(v)}`,
    panels,
  });
</script>

{@render children()}
