<script lang="ts">
  import * as Dialog from '../../src/components/ui/dialog';
  let open = $state(false), exiting = $state(false), mounted = $state(true);
  let nested = $state(false), dismissible = $state(true), count = $state(0), surfaceCount = $state(0);
  let initialFocus: HTMLElement | null = $state(null), opener: HTMLElement | null = $state(null);
  let timer: ReturnType<typeof setTimeout>;
  function show(event: MouseEvent) {
    clearTimeout(timer);
    opener = event.currentTarget as HTMLElement;
    exiting = false;
    open = true;
  }
  function close() {
    open = false;
    exiting = true;
    clearTimeout(timer);
    timer = setTimeout(() => exiting = false, 350);
  }
</script>

<button type="button" onclick={show}>Open from page</button>
<button type="button" onclick={() => count++}>Page action</button>
<button type="button" onclick={() => dismissible = !dismissible}>Toggle dismissal</button>
<button type="button" onclick={() => mounted = false}>Remove fixture</button>
<output aria-label="Page count">{count}</output>
<svelte:window onkeydown={event => { if (event.key === 'F2') mounted = false; }} />
{#if mounted}
  <Dialog.Layer {open} {exiting} {dismissible} label="Persistent surface editor"
    {initialFocus} returnFocus={opener} onDismiss={close}>
    <section id="persistent-surface" style="position:fixed;bottom:8px;left:8px;right:8px;background:var(--panel);padding:8px">
      <button type="button" onclick={show}>Open from surface</button>
      <button type="button" onclick={() => surfaceCount++}>Surface action</button>
      <output aria-label="Surface count">{surfaceCount}</output>
      {#if open}
        <button type="button" bind:this={initialFocus} onclick={close}>Done</button>
        <button type="button" onclick={() => nested = true}>Open second dialog</button>
        <Dialog.Root bind:open={nested}>
          <Dialog.Content label="Second dialog"><Dialog.Close>Close second dialog</Dialog.Close></Dialog.Content>
        </Dialog.Root>
      {/if}
    </section>
  </Dialog.Layer>
{/if}
