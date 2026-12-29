<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Icon } from '../icon';
  import type { IconName } from '../icon/icons';
  import PersistentGroup from './PersistentGroup.svelte';

  let {
    open = $bindable(false), snap = $bindable(0), title, children,
    launcher, launcherLabel, launcherIcon, initialSnap, onSnap, dismissible = true,
  }: {
    open?: boolean; snap?: number; title: string; children: Snippet;
    launcher?: Snippet; launcherLabel?: string; launcherIcon?: IconName;
    initialSnap?: () => number; onSnap?: (index: number) => void; dismissible?: boolean;
  } = $props();
</script>

{#snippet glyph()}
  {#if launcherIcon}<Icon name={launcherIcon} width="18" height="18" stroke-width="1.8" focusable="false" />{/if}
{/snippet}

<!-- Single-pane API, same pull drawer component, rail, physical surface,
     spacing, snap runner and focus behavior as multi-pane labs. -->
<PersistentGroup panes={[{ id: 'main', label: launcherLabel ?? title, panelLabel: title, icon: glyph, caption: launcher }]}
  pane="main" label={title} single bind:open bind:snap {dismissible}
  readSnap={() => initialSnap?.() ?? snap} onSnap={(_, index) => onSnap?.(index)}>
  {#snippet content()}{@render children()}{/snippet}
</PersistentGroup>
