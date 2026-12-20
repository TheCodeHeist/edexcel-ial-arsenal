<script lang="ts">
  /* Holds whether the dialog is open and shares it with the other parts (docs/components.md, design-system/ui/dialog.md).
     <Dialog.Root bind:open> … </Dialog.Root>. onOpenChange runs whenever a part opens or closes it. */
  import type { Snippet } from 'svelte';
  import { setDialog } from './context.svelte';

  let { open = $bindable(false), onOpenChange, children }: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    children: Snippet;
  } = $props();

  const id = $props.id();
  let hasTitle = $state(false);
  let hasDescription = $state(false);

  setDialog({
    get open() { return open; },
    set open(v: boolean) { if (v !== open) { open = v; onOpenChange?.(v); } },
    titleId: `${id}-title`,
    descriptionId: `${id}-desc`,
    get hasTitle() { return hasTitle; },
    set hasTitle(v: boolean) { hasTitle = v; },
    get hasDescription() { return hasDescription; },
    set hasDescription(v: boolean) { hasDescription = v; },
  });
</script>

{@render children()}
