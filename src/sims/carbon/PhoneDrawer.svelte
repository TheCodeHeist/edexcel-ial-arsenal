<script lang="ts">
  /* The New Design phone uses the same real-box morph and drag handoff as
     the Colour Bench. Classic keeps its established modal drawer. */
  import type { Snippet } from 'svelte';
  import * as Drawer from '../../components/ui/drawer';
  import Seg from '../../components/ui/Seg.svelte';
  import { drawerSnapMemory } from '../../lib/drawerSnapMemory';

  type P = 'c' | 'r';
  let { panes, open = $bindable(false), pane = $bindable(), nudge = null, tip, content: renderPane, modern = false }: {
    panes: readonly (readonly [P, string, string, (string | number)?])[];
    open: boolean; pane: P; nudge?: P | null; tip?: string; content: Snippet<[P]>; modern?: boolean;
  } = $props();

  let group = $state<{ close: (restoreFocus?: boolean) => void; suspendForItemDrag: () => boolean; finishItemDrag: (placed: boolean) => void }>();
  // Do not build the material inventories before the student opens them.
  // Keep visited panes mounted to retain search, scroll and drag handoff state.
  let mounted = $state<Record<P, boolean>>({ c: false, r: false });
  $effect(() => { if (modern && open && !mounted[pane]) mounted[pane] = true; });
  const stops = drawerSnapMemory<P>('carbon-alchemy', () => 'expanded');
  const readSnap = (value: P) => stops.readSnap(value) === 'expanded' ? 1 : 0;
  const onSnap = (value: P, index: number) => stops.saveSnap(value, index === 1 ? 'expanded' : 'compact');
  function compactHeight(_value: P, viewport: number) {
    const short = viewport < 480;
    return Math.round(Math.min(Math.max(short ? 195 : 280, viewport * .54), viewport * .67, 500));
  }

  export function close(restoreFocus = false) {
    if (modern) group?.close(restoreFocus);
    else open = false;
  }
  export function suspendForItemDrag() {
    if (modern) return group?.suspendForItemDrag() ?? false;
    close();
    return false;
  }
  export function finishItemDrag(placed: boolean) { group?.finishItemDrag(placed); }

  function toggle(p: P) { if (open && pane === p) open = false; else { pane = p; open = true; } }
  $effect(() => { document.documentElement.classList.toggle('sheet-open', !modern && open); });
  $effect(() => () => document.documentElement.classList.remove('sheet-open'));
</script>

{#snippet compoundIcon()}{@html panes[0][2]}{/snippet}
{#snippet reagentIcon()}{@html panes[1][2]}{/snippet}

{#if modern}
  <div class="carbon-dock">
    <Drawer.PersistentGroup panes={[{ id: 'c', label: 'Compounds', icon: compoundIcon }, { id: 'r', label: 'Reagents', icon: reagentIcon }]} bind:this={group} bind:pane bind:open realMorph {compactHeight}
      label="Lab materials" {readSnap} {onSnap}>
      {#snippet content(key)}
        <div class="cb-drawer carbon-materials">
          {#if tip}<p class="carbon-drawer-tip">{tip}</p>{/if}
          {#if mounted[key] || (open && pane === key)}{@render renderPane(key)}{/if}
        </div>
      {/snippet}
    </Drawer.PersistentGroup>
  </div>
{:else}
<nav class="dock" aria-label="Open a drawer">
  {#each panes as [id, label, icon, count] (id)}
    <button type="button" class:nudge={nudge === id && !open} onclick={() => toggle(id)}>{@html icon}<span>{label}</span>{#if count}<b>{count}</b>{/if}</button>
  {/each}
</nav>

<Drawer.Root bind:open>
  <Drawer.Content label={panes.find(([id]) => id === pane)?.[1] ?? 'Drawer'} class="cb-drawer">
    <Drawer.Header close={false} class="cb-drawer-head">
      <Seg label="Drawer" options={panes.map(([id, label]) => [id, label] as const)} bind:value={pane} />
      {#if tip}<span class="cb-drawer-tip">{tip}</span>{/if}
    </Drawer.Header>
    <Drawer.Body class="cb-drawer-body">{@render renderPane(pane)}</Drawer.Body>
  </Drawer.Content>
</Drawer.Root>
{/if}
