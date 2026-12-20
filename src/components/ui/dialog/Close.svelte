<script lang="ts">
  /* Closes the dialog. With no children it is the round ✕ button every dialog uses; with children it is a plain
     button holding them (style it with a class), for a "Done" or "Cancel" in the footer. */
  import type { Snippet } from 'svelte';
  import { useDialog } from './context.svelte';

  let { label, class: cls = '', onclick, children }: {
    label?: string;
    class?: string;
    onclick?: () => void;
    children?: Snippet;
  } = $props();
  const ctx = useDialog('Close');
  const close = () => { onclick?.(); ctx.open = false; };
</script>

{#if children}
  <button type="button" class={cls} onclick={close}>{@render children()}</button>
{:else}
  <button type="button" class="ui-dialog-close {cls}" aria-label={label ?? 'Close'} onclick={close}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
  </button>
{/if}
