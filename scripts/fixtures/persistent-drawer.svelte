<script lang="ts">
  import * as Dialog from '../../src/components/ui/dialog';
  let dialogMounted = $state(true);
  let dialogCount = $state(0), kernelCount = $state(0);
  import * as Drawer from '../../src/components/ui/drawer';
  let open = $state(false), snap = $state(0), remembered = $state(0), manualCount = $state(0), stage = $state(0), dismissible = $state(true);
</script>
<button type="button" onclick={() => stage++}>Stage action</button>
<label>Outside note <input type="text" /></label>
<button type="button" aria-pressed={!dismissible} onclick={() => (dismissible = false)}>Require Done</button>
<output aria-label="Stage count">{stage}</output>
<output aria-label="Snap state">{snap}:{remembered}:{manualCount}</output>
<svelte:window onkeydown={(event) => { if (event.key === 'F2') dialogMounted = false; }} />
{#if dialogMounted}
<Dialog.Root>
  <Dialog.Trigger>Open native dialog</Dialog.Trigger>
  <Dialog.Content label="Native dialog test">
    <button type="button" onclick={() => dialogCount++}>Dialog action</button>
    <output aria-label="Dialog count">{dialogCount}</output>
    <label>Dialog search <input type="text" /></label>
    <Dialog.Close>Close native dialog</Dialog.Close>
  </Dialog.Content>
</Dialog.Root>
{/if}
<section id="kernel-panel" aria-label="Kernel test panel">
  <button type="button" onclick={() => kernelCount++}>Kernel action</button>
  <output aria-label="Kernel count">{kernelCount}</output>
</section>
<Drawer.Persistent title="Controls" {dismissible} bind:open bind:snap initialSnap={() => remembered}
  onSnap={(index) => { remembered = index; manualCount++; }}>
  <label>Number <input type="number" /></label>
  <button type="button">Another field</button>
</Drawer.Persistent>
