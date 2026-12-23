<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { Icon } from '../../components/ui/icon';
  import * as Drawer from '../../components/ui/drawer';
  import { drawerSnapMemory } from '../../lib/drawerSnapMemory';
  import './persistent-panels.css';

  type Pane = 'controls' | 'learn';
  let { variant, controls, learn }: { variant: string; controls: Snippet; learn: Snippet } = $props();
  const heights = drawerSnapMemory<Pane>(untrack(() => `kinetics:${variant}`),
    id => id === 'controls' && (variant === 'kn-measure' || variant === 'kn-orders') ? 'expanded' : 'compact');
  let pane = $state<Pane>('controls');
</script>

{#snippet controlsIcon()}<Icon name="sliders" width="18" height="18" stroke-width="1.8" focusable="false" />{/snippet}
{#snippet learnIcon()}<Icon name="notebook" width="18" height="18" stroke-width="1.8" focusable="false" />{/snippet}

<Drawer.PersistentGroup label="Kinetics workspace panels" bind:pane
  panes={[{ id: 'controls', label: 'Controls', icon: controlsIcon }, { id: 'learn', label: 'Learn', icon: learnIcon }]}
  readSnap={(id) => heights.readSnap(id) === 'expanded' ? 1 : 0}
  onSnap={(id, index) => heights.saveSnap(id, index === 1 ? 'expanded' : 'compact')}>
  {#snippet content(id)}
    <div class="kinetics-pane-content {variant}" class:kinetics-learn={id === 'learn'}>
      {#if id === 'controls'}{@render controls()}{:else}{@render learn()}{/if}
    </div>
  {/snippet}
</Drawer.PersistentGroup>
