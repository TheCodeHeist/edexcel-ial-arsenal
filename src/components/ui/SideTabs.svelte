<script lang="ts">
  /* The tabs at the top of the right-hand side window: Kernel or the formula booklet (lib/ui/sideWindow.svelte.ts). Both
     are always there, so either is one click away. Choosing one docks it, even if it was last used as a floating window
     or a pop-up: it was picked from a side window. */
  import { store } from '../../lib/util';
  import { kernel, dockKernel } from '../../lib/kernel/store.svelte';
  import type { SideApp } from '../../lib/ui/sideWindow.svelte';

  let { me }: { me: SideApp } = $props();
  function pick(to: SideApp) {
    if (to === me) return;
    if (to === 'kernel') dockKernel(true);
    else { store.set('booklet-dock', true); dispatchEvent(new CustomEvent('arsenal-booklet', { detail: 'open' })); }
  }
</script>

<div class="seg side-tabs" role="group" aria-label="Side window">
  <button type="button" aria-pressed={me === 'kernel'} onclick={() => pick('kernel')}>Kernel{#if kernel.busy && me !== 'kernel'}<i class="side-dot" aria-hidden="true"></i><span class="sr-only"> (still answering)</span>{/if}</button>
  <button type="button" aria-pressed={me === 'booklet'} onclick={() => pick('booklet')}>Booklet</button>
</div>
