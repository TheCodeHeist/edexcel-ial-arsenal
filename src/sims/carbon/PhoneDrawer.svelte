<script lang="ts" generics="P extends string">
  /* Phones (≤760px) never make you scroll between items and their drop target (design book §7): a floating dock
     opens a Drawer (ui/drawer) holding the items. It rests at two heights: tap or drag the notch to switch, swipe
     down, tap outside, press Escape or Done to close. Tapping an item adds it and closes the drawer; holding one
     closes it at once so the item can be dropped on the circle (dnd.ts).
     panes: [id, label, icon SVG, count?]. nudge: the pane to pulse (what the student needs next). */
  import type { Snippet } from 'svelte';
  import * as Drawer from '../../components/ui/drawer';
  import Seg from '../../components/ui/Seg.svelte';

  let { panes, open = $bindable(false), pane = $bindable(), nudge = null, tip, content }: {
    panes: readonly (readonly [P, string, string, (string | number)?])[];
    open: boolean; pane: P; nudge?: P | null; tip?: string; content: Snippet<[P]>;
  } = $props();

  let snap = $state(1);
  function toggle(p: P) { if (open && pane === p) open = false; else { pane = p; open = true; } }
  // the dock hides while the drawer is up
  $effect(() => { document.documentElement.classList.toggle('sheet-open', open); });
  $effect(() => () => document.documentElement.classList.remove('sheet-open'));
</script>

<nav class="dock" aria-label="Open a drawer">
  {#each panes as [id, label, icon, count] (id)}
    <button type="button" class:nudge={nudge === id && !open} onclick={() => toggle(id)}>{@html icon}<span>{label}</span>{#if count}<b>{count}</b>{/if}</button>
  {/each}
</nav>

<Drawer.Root bind:open>
  <Drawer.Content label={panes.find(([id]) => id === pane)?.[1] ?? 'Drawer'} class="cb-drawer" snapPoints={[0.5, 0.78]} bind:snap>
    <Drawer.Header close={false} class="cb-drawer-head">
      <Seg label="Drawer" options={panes.map(([id, label]) => [id, label] as const)} bind:value={pane} />
      {#if tip}<span class="cb-drawer-tip">{tip}</span>{/if}
      <Drawer.Close class="btn">Done</Drawer.Close>
    </Drawer.Header>
    <Drawer.Body class="cb-drawer-body">{@render content(pane)}</Drawer.Body>
  </Drawer.Content>
</Drawer.Root>
