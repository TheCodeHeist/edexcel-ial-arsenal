<script lang="ts">
  import * as Drawer from '../../src/components/ui/drawer';
  import * as Dialog from '../../src/components/ui/dialog';

  const panes = [{ id: 'stock', label: 'Stock' }, { id: 'notebook', label: 'Notebook' }] as const;
  type Pane = (typeof panes)[number]['id'];
  let pane = $state<Pane>('stock'), open = $state(false), snap = $state(0);
  let drawer = $state<ReturnType<typeof Drawer.PersistentGroup<Pane>>>();
  let stageHits = $state(0), lastHits = $state(0), dialogHits = $state(0), drops = $state(0), captures = $state(0), manual = $state(0);
  let dialogMounted = $state(true), noteMounted = $state(true);
  const memory: Record<Pane, number> = { stock: 0, notebook: 1 };
  let pointer: { id: number; source: HTMLElement } | undefined;

  function removeFocusedInput(event: KeyboardEvent) {
    if (event.key === 'F2') dialogMounted = false;
    if (event.key === 'F3') noteMounted = false;
  }

  function grab(event: PointerEvent) {
    if (pointer || !drawer?.suspendForItemDrag()) return;
    const source = event.currentTarget as HTMLElement;
    source.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, source };
  }
  function move(event: PointerEvent) {
    if (pointer?.id === event.pointerId && pointer.source.isConnected && pointer.source.hasPointerCapture(event.pointerId)) captures++;
  }
  function finish(event: PointerEvent, allowed: boolean) {
    if (pointer?.id !== event.pointerId) return;
    const valid = allowed && !!document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-board]');
    pointer = undefined;
    if (valid) drops++;
    drawer?.finishItemDrag(valid);
  }
</script>
<svelte:window onkeydown={removeFocusedInput} onpointermove={move} onpointerup={(event) => finish(event, true)} onpointercancel={(event) => finish(event, false)} />
<section class="board" data-board aria-label="Stage">
  <button type="button" onclick={() => stageHits++}>Stage action</button>
  {#if dialogMounted}
  <Dialog.Root>
    <Dialog.Trigger>Open native dialog</Dialog.Trigger>
    <Dialog.Content label="Independent native dialog">
      <button type="button" onclick={() => dialogHits++}>Dialog action</button>
      <output aria-label="Dialog count">{dialogHits}</output>
      <label>Dialog search <input type="text" /></label>
      <Dialog.Close>Close native dialog</Dialog.Close>
    </Dialog.Content>
  </Dialog.Root>
  {/if}
</section>
<output aria-label="Stage count">{stageHits}</output>
<output aria-label="Placed">{drops}</output>
<output aria-label="Last stock count">{lastHits}</output>
<output aria-label="Capture events">{captures}</output>
<output aria-label="Drawer state">{pane}:{snap}:{open}:{manual}</output>
<Drawer.PersistentGroup bind:this={drawer} {panes} bind:pane bind:open bind:snap
  readSnap={(value) => memory[value]}
  onSnap={(value, index) => { memory[value] = index; manual++; }}>
  {#snippet content(value)}
    {#if value === 'stock'}
      <section aria-label="Stock items">
        <p class="rows">Inventory</p>
        <button type="button" class="part" onpointerdown={grab} onlostpointercapture={(event) => finish(event, false)}>Drag part</button>
        <p class="rows">End of stock</p>
        <button type="button" onclick={() => lastHits++}>Last stock item</button>
      </section>
    {:else}
      <section aria-label="Notebook entries">
        <p class="rows">Observations</p>
        {#if noteMounted}<label>Note <input type="text" /></label>{/if}
        <p class="rows">End of entries</p>
      </section>
    {/if}
  {/snippet}
</Drawer.PersistentGroup>
<style>
  .board{height:102px;width:100%}
  .rows{height:420px}
  .part{touch-action:none;min-height:44px}
</style>
