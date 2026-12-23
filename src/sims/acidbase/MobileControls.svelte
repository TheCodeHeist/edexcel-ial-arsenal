<script lang="ts">
  import type { Snippet } from 'svelte';
  import * as Drawer from '../../components/ui/drawer';
  import { SHEET_SNAPS } from '../../components/ui/dialog/sheet';
  import { buttonClass } from '../../components/ui/button';
  import { drawerSnapMemory } from '../../lib/drawerSnapMemory';

  let { id, scope, labClass, host, children }: {
    id: string; scope: string; labClass: string; host?: HTMLElement; children: Snippet;
  } = $props();
  let open = $state(false), snap = $state(0);
  // These particular overlays originally opened to the half-height stop.
  // An explicit copy keeps the standard geometry without the full-first
  // policy for other native mobile sheets.
  const stops = [...SHEET_SNAPS];
  const memory = $derived(drawerSnapMemory(scope, () => 'compact'));

  $effect(() => {
    if (!host) return;
    const layout = host;
    const show = () => {
      snap = memory.readSnap('controls') === 'expanded' ? 1 : 0;
      open = true;
    };
    layout.addEventListener('arsenal-sim-open-controls', show);
    return () => layout.removeEventListener('arsenal-sim-open-controls', show);
  });

  function remember(next: number) {
    if (next === snap) return;
    snap = next;
    // There are no text editors in these two reference/control panels.
    if (open) memory.saveSnap('controls', next === 1 ? 'expanded' : 'compact');
  }
</script>

<Drawer.Root bind:open>
  <Drawer.Content {id} snapPoints={stops} bind:snap={() => snap, remember} sheetPreset="calm-dim">
    <Drawer.Header title="Controls" close={false}>
      {#snippet actions()}<Drawer.Close class={buttonClass()}>Done</Drawer.Close>{/snippet}
    </Drawer.Header>
    <Drawer.Body class={labClass}>
      {@render children()}
    </Drawer.Body>
  </Drawer.Content>
</Drawer.Root>
