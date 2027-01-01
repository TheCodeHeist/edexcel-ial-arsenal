<script lang="ts">
  /* The New Year window for 2027 (src/lib/newYear.ts opens it, once in each browser). A wide window on a computer or a
     tablet, and a sheet as tall as its content on a phone, which has its own drawing with 20 above 27.
     The drawing is put in the page as it is, not as an <img>, because its colours are the site's own variables: it
     follows every palette, and light or dark, like the rest of the page. It comes from our own files only. */
  import * as Dialog from '../ui/dialog';
  import { Button } from '../ui/button';
  import Fireworks from './Fireworks.svelte';

  let { open = $bindable(true), picture, phone, onClosed }: {
    open?: boolean;
    /** the drawing's SVG */
    picture: string;
    phone: boolean;
    onClosed?: () => void;
  } = $props();
</script>

{#snippet wishes()}
  <div class="ny-wish">
    <p>May 2027 bring you good health, steady progress and grades you’re proud of.</p>
    <p>If you’re sitting exams this January, good luck. You’ve got this!</p>
  </div>
{/snippet}

<Dialog.Root bind:open>
  <Dialog.Content size="lg" align="center" fitInitialSnap {onClosed}>
    {#snippet behind()}<Fireworks />{/snippet}
    <Dialog.Header title="Happy New Year!" closeLabel="Close the New Year message" />
    <Dialog.Body class="ny-body">
      <div class="ny-art">{@html picture}</div>
      {#if phone}{@render wishes()}{/if}
    </Dialog.Body>
    {#if !phone}
      <Dialog.Footer>
        {@render wishes()}
        <Button variant="primary" data-autofocus onclick={() => { open = false; }}>Let’s start</Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>

<style>
  /* the drawing runs from edge to edge, so the body's own padding goes to the words instead */
  :global(.ui-dialog-body.ny-body){padding:0}
  .ny-art{background:var(--bg)}
  /* on a short screen the drawing gives up height before the words have to scroll */
  .ny-art :global(svg){display:block;width:100%;height:auto;max-height:54dvh}
  .ny-wish{flex:1 1 320px;font-size:15px;line-height:1.45;color:var(--ink)}
  .ny-wish p{margin:0}
  .ny-wish p + p{margin-top:2px;color:var(--muted)}
  .ny-art + .ny-wish{padding:14px 16px 20px;border-top:1px solid var(--line)}
  .ny-art + .ny-wish p + p{margin-top:6px}
</style>
