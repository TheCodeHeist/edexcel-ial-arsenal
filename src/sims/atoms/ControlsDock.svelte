<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Persistent } from '../../components/ui/drawer';
  import { drawerSnapMemory } from '../../lib/drawerSnapMemory';

  let { scope, title, phoneControls, hidden, children }: {
    scope: string; title: string; phoneControls: boolean; hidden: boolean; children: Snippet;
  } = $props();

  // A mode's controls and explanations share one pane and one saved height.
  const heightPreference = $derived(drawerSnapMemory<'controls'>(`atoms:${scope}`, () => 'compact'));
</script>

{#if phoneControls}
  {#if !hidden}
    <Persistent title={`${title} controls`}
      initialSnap={() => heightPreference.readSnap('controls') === 'expanded' ? 1 : 0}
      onSnap={(index) => heightPreference.saveSnap('controls', index === 1 ? 'expanded' : 'compact')}>
      {#snippet launcher(open)}{open ? 'Done' : 'Controls'}{/snippet}
      <div class="side">{@render children()}</div>
    </Persistent>
  {/if}
{:else}
  <aside class="side">{@render children()}</aside>
{/if}
