<script lang="ts">
  /* The notch at the top of every bottom sheet: the Drawer's, a Dialog's on a phone, and the labs' phone panels
     (SimWorkspace). It is where the sheet is dragged from. With more than one snap point it is also a button: a tap
     steps to the next snap point, and the arrow keys, Home and End move between them. The sheet engine
     (sheet.ts) lights it up while it is held. */
  import type { SheetMotion } from './sheet';
  let { engine, steps = false, label = 'Make this panel taller or shorter (arrow keys)' }: {
    /** the engine moving this sheet; a getter, because it is made after the notch renders */
    engine: () => SheetMotion | null;
    /** true when the sheet has more than one snap point */
    steps?: boolean;
    label?: string;
  } = $props();
</script>

<div class="ui-grab" data-drag-handle>
  {#if steps}
    <button type="button" class="ui-notch" aria-label={label}
      onclick={() => engine()?.cycle()} onkeydown={(e) => engine()?.keys(e)}><i></i></button>
  {:else}
    <span class="ui-notch" aria-hidden="true"><i></i></span>
  {/if}
</div>
