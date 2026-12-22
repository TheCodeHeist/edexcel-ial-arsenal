<script lang="ts">
  /* A Sheet is a Dialog that comes in from the side of a wide screen, full height (design-system/ui/sheet.md): for a
     panel of settings or details that belongs beside the page rather than over the middle of it. On a phone it is a
     bottom sheet, like every dialog. Same component as Dialog.Content, so it can't drift from it. */
  import type { ComponentProps } from 'svelte';
  import DialogContent from '../dialog/Content.svelte';

  let { side = 'right', snap = $bindable(0), ...props }: Omit<ComponentProps<typeof DialogContent>, 'kind' | 'align' | 'snap'> & {
    side?: 'left' | 'right';
    snap?: number;
  } = $props();
</script>

<DialogContent {...props} bind:snap data-side={side} />
