<script lang="ts">
  /* The row of tabs: role="tablist", a sliding underline under the chosen one. Arrow keys move to the next tab and
     choose it (Home/End to the ends); Tab leaves the row, because only the chosen tab is in the tab order. Tabs come
     from `options` ([value, label, count?]) or as <Tabs.Trigger>s. */
  import type { Snippet } from 'svelte';
  import { indicator } from '../../../lib/motion';
  import Trigger from './Trigger.svelte';

  let { label, options, class: cls = '', children }: {
    /** what the tabs are, for screen readers ("Insights views") */
    label: string;
    options?: readonly (readonly [unknown, string, (number | string)?])[];
    class?: string;
    children?: Snippet;
  } = $props();

  function keys(e: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const all = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)')];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const to = all[e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
    to.focus();
    to.click();
  }
</script>

<div class="subtabs {cls}" role="tablist" tabindex="-1" aria-label={label} use:indicator onkeydown={keys}>
  {#if options}
    {#each options as [v, text, n] (v)}
      <Trigger value={v}>{text}{#if n !== undefined} <span>{n}</span>{/if}</Trigger>
    {/each}
  {/if}
  {@render children?.()}
</div>
