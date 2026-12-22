<script lang="ts">
  /* Holds whether the menu is open and shares it with the other parts (design-system/ui/dropdown-menu.md).
     <DropdownMenu.Root bind:open> <DropdownMenu.Trigger …/> <DropdownMenu.Content …> items </DropdownMenu.Content> */
  import type { Snippet } from 'svelte';
  import { setMenu } from './context.svelte';

  let { open = $bindable(false), onOpenChange, children }: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    children: Snippet;
  } = $props();

  const id = $props.id();
  let anchor = $state<HTMLElement | null>(null);
  let start = $state<'first' | 'last'>('first');

  setMenu({
    get open() { return open; },
    set open(v: boolean) { if (v !== open) { open = v; onOpenChange?.(v); } },
    get anchor() { return anchor; },
    set anchor(v: HTMLElement | null) { anchor = v; },
    get start() { return start; },
    set start(v: 'first' | 'last') { start = v; },
    contentId: `${id}-menu`,
  });
</script>

{@render children()}
