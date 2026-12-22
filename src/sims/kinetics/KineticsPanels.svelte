<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import * as Drawer from '../../components/ui/drawer';
  import { drawerSnapMemory } from '../../lib/drawerSnapMemory';
  import './persistent-panels.css';

  type Pane = 'controls' | 'learn';
  let { variant, controls, learn }: { variant: string; controls: Snippet; learn: Snippet } = $props();
  const heights = drawerSnapMemory<Pane>(untrack(() => `kinetics:${variant}`),
    id => id === 'controls' && (variant === 'kn-measure' || variant === 'kn-orders') ? 'expanded' : 'compact');
  let pane = $state<Pane>('controls');
</script>

<Drawer.PersistentGroup label="Kinetics workspace panels" bind:pane
  panes={[{ id: 'controls', label: 'Controls' }, { id: 'learn', label: 'Learn' }]}
  readSnap={(id) => heights.readSnap(id) === 'expanded' ? 1 : 0}
  onSnap={(id, index) => heights.saveSnap(id, index === 1 ? 'expanded' : 'compact')}>
  {#snippet content(id)}
    <div class="kinetics-pane-content {variant}">
      {#if id === 'controls'}{@render controls()}{:else}{@render learn()}{/if}
    </div>
  {/snippet}
</Drawer.PersistentGroup>
