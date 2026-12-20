<script lang="ts">
  /* Holds whether the popover is open and shares it with the other parts (design-system/ui/popover.md).
     <Popover.Root bind:open> <Popover.Trigger …/> <Popover.Content …/> </Popover.Root> */
  import type { Snippet } from 'svelte';
  import { setPopover } from './context.svelte';

  let { open = $bindable(false), onOpenChange, children }: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    children: Snippet;
  } = $props();

  const id = $props.id();
  let anchor = $state<HTMLElement | null>(null);

  setPopover({
    get open() { return open; },
    set open(v: boolean) { if (v !== open) { open = v; onOpenChange?.(v); } },
    get anchor() { return anchor; },
    set anchor(v: HTMLElement | null) { anchor = v; },
    contentId: `${id}-popover`,
  });
</script>

{@render children()}
