<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { IconName } from '../icon/icons';
  import Persistent from './Persistent.svelte';
  import { drawerSnapMemory } from '../../../lib/drawerSnapMemory';

  let { scope, title = 'Controls', launcherLabel, launcherIcon = 'sliders', labClass, children, open = $bindable(false) }: {
    /** Stable simulation and mode key, e.g. fields:lorentz. */
    scope: string;
    title?: string;
    /** Optional short launcher text when the panel needs a fuller accessible title. */
    launcherLabel?: string;
    launcherIcon?: IconName;
    /** Preserve the existing lab-specific control selectors inside the sheet. */
    labClass?: string;
    children: Snippet;
    /** Optional control for mode changes and native modal handoffs. */
    open?: boolean;
  } = $props();
  const memory = $derived(drawerSnapMemory(scope, () => 'compact'));
</script>

<Persistent {title} {launcherIcon} bind:open
  initialSnap={() => memory.readSnap('controls') === 'expanded' ? 1 : 0}
  onSnap={(index) => memory.saveSnap('controls', index === 1 ? 'expanded' : 'compact')}>
  {#snippet launcher(isOpen)}{isOpen ? 'Done' : launcherLabel ?? title}{/snippet}
  <div class={['sim-controls-content', labClass]}>{@render children()}</div>
</Persistent>

<style>
  .sim-controls-content > :global(.side) {
    margin:0; padding-bottom:8px; border:0; background:transparent; box-shadow:none;
  }
  /* Prevent Safari's focus zoom without changing inline form sizes. */
  .sim-controls-content :global(input[type="number"]) { font-size:16px; }
</style>
