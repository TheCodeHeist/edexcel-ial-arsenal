<script lang="ts">
  /* The handle in the gutter beside a docked window: drag it, or focus it and press ← and →. A grip shows in the middle
     of the gutter on hover, focus or drag. Pass the window's resizer() handlers, or leave them out when the page handles
     the presses itself (the question list's, which is drawn without JavaScript and wired up by explorerDock.ts). */
  import type { HTMLAttributes } from 'svelte/elements';
  import type { Edge } from './dock';

  let { edge, label, dragging = false, class: cls = '', ...rest }: Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'role'> & {
    /** the side of the page the window is on; the handle sits in the gutter on its other side */
    edge: Edge;
    /** "Resize the booklet (left and right arrow keys)" */
    label: string;
    dragging?: boolean;
    /** the window's own class for it, if its page shows or hides it */
    class?: string;
  } = $props();
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div class="ui-resize {cls}" class:on={dragging} data-edge={edge} role="separator" aria-orientation="vertical" tabindex="0" aria-label={label} {...rest}></div>
