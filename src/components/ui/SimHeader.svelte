<script lang="ts" generics="T extends string">
  /* The simulation top bar: title | theme pill | mode tabs (design book §2). The eyebrow starts with a link back to
     the subject page on the hub. Tabs are [value, long label, short label for phones?]. */
  import { tick } from 'svelte';
  import ThemePicker from './ThemePicker.svelte';
  import PerfPicker from './PerfPicker.svelte';
  import CommandPalette from './CommandPalette.svelte';
  import DataBooklet from './DataBooklet.svelte';
  import { indicator } from '../../lib/motion';
  import { kernel } from '../../lib/kernel/store.svelte';
  let { title, accent = 1, eyebrow, back, tabs, value, onselect }: {
    title: string; accent?: number; eyebrow: string; back: { href: string; label: string };
    tabs: readonly (readonly [T, string, string?])[]; value: T; onselect: (v: T) => void;
  } = $props();

  let tabEl = $state<HTMLElement>();
  $effect(() => {
    void value;
    tick().then(() => {
      const cur = tabEl?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (cur && tabEl && tabEl.scrollWidth > tabEl.clientWidth + 2) {
        cur.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
      }
    });
  });
</script>

<header class="top">
  <div class="brand">
    <div class="sim-back-row">
      <a class="home-link" href={back.href} aria-label={`Back to ${back.label}`}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
        <span>{back.label}</span>
      </a>
      <p class="eyebrow">{eyebrow}</p>
    </div>
    <h1><span class="d">{title.slice(0, accent)}</span>{title.slice(accent)}</h1>
  </div>
  <div class="top-tools">
    <CommandPalette />
    <DataBooklet />
    <button type="button" class="perf-btn tool-icon sim-ai-btn" aria-label="Ask Kernel AI" title="Ask Kernel AI" onclick={() => (kernel.open = true)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" />
      </svg>
    </button>
    <ThemePicker />
    <PerfPicker />
  </div>
  <div class="tabs" bind:this={tabEl} data-count={tabs.length} role="tablist" aria-label="Mode" use:indicator>
    {#each tabs as [v, long, short] (v)}
      <button role="tab" type="button" aria-selected={value === v} aria-label={long} onclick={() => onselect(v)}>
        {#if short}<span class="lg">{long}</span><span class="sm">{short}</span>{:else}{long}{/if}
      </button>
    {/each}
  </div>
</header>
