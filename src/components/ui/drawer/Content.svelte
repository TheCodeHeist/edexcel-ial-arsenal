<script lang="ts">
  /* A Drawer is a Dialog that always comes up from the bottom and can be dragged by its notch, rest at snap points
     and be flicked away (design-system/ui/drawer.md). It is the same component as Dialog.Content, so the two can
     never drift apart: only the form differs. */
  import type { ComponentProps } from 'svelte';
  import DialogContent from '../dialog/Content.svelte';

  let { snap = $bindable(0), ...props }: Omit<ComponentProps<typeof DialogContent>, 'kind' | 'align' | 'snap'> & { snap?: number } = $props();
</script>

<DialogContent {...props} bind:snap kind="drawer" />
