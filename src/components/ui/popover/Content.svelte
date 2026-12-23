<script lang="ts">
  /* The popover itself (design-system/ui/popover.md). popover.ts does the work: the top layer, the place beside its
     button, closing on Escape or a press outside, focus, and the bottom-sheet form on a phone. This part only exists
     while it's open (and while it slides away), so its content is built fresh each time. */
  import { untrack, type Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { usePopover } from './context.svelte';
  import { openPopover, type PopoverAlign, type PopoverHandle, type PopoverSide } from './popover';

  let { label, side = 'bottom', align = 'start', gap = 6, sheet = true, anchor, onOutside, class: cls = '', children, ...rest }:
    Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'children'> & {
    /** what a screen reader announces for it */
    label: string;
    /** which side of its button it opens on; it flips when there's only room on the other */
    side?: PopoverSide;
    /** how it lines up with its button along that side */
    align?: PopoverAlign;
    gap?: number;
    /** false keeps the popover tied to its trigger on a phone as well. */
    sheet?: boolean;
    /** what it sits beside, when that isn't a <Popover.Trigger> */
    anchor?: HTMLElement | null;
    /** a press outside is about to close it: e.preventDefault() keeps the press from reaching the page */
    onOutside?: (e: PointerEvent) => void;
    class?: string;
    children: Snippet;
  } = $props();

  const ctx = usePopover('Content');
  let el = $state<HTMLDivElement>();
  let shown = $state(false);
  let handle: PopoverHandle | null = null;

  $effect(() => { if (ctx.open) shown = true; });

  $effect(() => {
    const open = ctx.open;
    if (!el) return;
    untrack(() => {
      if (open && !handle) {
        const at = anchor ?? ctx.anchor;
        if (!at) return;
        handle = openPopover(el!, at, { side, align, gap, sheet, onOutside, onDismiss: () => { ctx.open = false; } });
      } else if (!open && handle) {
        const h = handle;
        handle = null;
        void h.close().then(() => { if (!ctx.open) shown = false; });
      }
    });
  });

  $effect(() => () => { void handle?.close(); handle = null; });
</script>

{#if shown}
  <div class="ui-popover {cls}" bind:this={el} id={ctx.contentId} role="dialog" aria-label={label} {...rest}>
    {#if sheet}
      <div class="ui-grab" data-drag-handle><button type="button" class="ui-notch" aria-label="Make this taller or shorter (arrow keys)"><i></i></button></div>
    {/if}
    {@render children()}
  </div>
{/if}
