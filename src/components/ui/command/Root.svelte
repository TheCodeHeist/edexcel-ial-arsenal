<script lang="ts">
  /* Command (design-system/ui/command.md): a box to type in over a list of rows, worked from the keyboard. ↑ and ↓ move
     the active row (round from the end to the start), Enter runs it, hovering makes a row active. The focus stays in
     the box the whole time; screen readers follow the active row through aria-activedescendant.
     It doesn't match rows to what's typed: the feature does that and draws the rows it wants (the control centre asks
     lib/control). Root holds the state and draws nothing; put Input and List where they belong. */
  import type { Snippet } from 'svelte';
  import { tick } from 'svelte';
  import { SvelteMap } from 'svelte/reactivity';
  import { setCommand, type Choose } from './context.svelte';

  let { active = $bindable(0), onActiveChange, children }: {
    /** the active row's index */
    active?: number;
    /** after ↑, ↓ or the pointer moved the active row */
    onActiveChange?: (i: number) => void;
    children: Snippet;
  } = $props();

  const id = $props.id();
  const rows = new SvelteMap<number, Choose>();
  const ctx = setCommand({
    get active() { return active; },
    get count() { return rows.size; },
    listId: `${id}-list`,
    itemId: (i) => `${id}-${i}`,
    move(i, show = false) {
      const n = rows.size;
      if (!n) return;
      const to = ((i % n) + n) % n;
      if (to !== active) { active = to; onActiveChange?.(to); }
      if (show) tick().then(() => document.getElementById(ctx.itemId(to))?.scrollIntoView({ block: 'nearest' }));
    },
    choose(e) { rows.get(active)?.(e); },
    add(i, f) {
      rows.set(i, f);
      return () => { if (rows.get(i) === f) rows.delete(i); };
    },
  });
</script>

{@render children()}
