<script lang="ts">
  /* A button that closes the popover. On a phone's sheet it is hidden from sight (a tap outside or a drag down closes
     it there) but stays for keyboards and screen readers. */
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { usePopover } from './context.svelte';

  let { class: cls = '', children, onclick, ...rest }: HTMLButtonAttributes & { children?: Snippet } = $props();
  const ctx = usePopover('Close');
</script>

<button type="button" class={cls} data-popover-close aria-label={children ? undefined : 'Close'} {...rest}
  onclick={(e) => { onclick?.(e); if (!e.defaultPrevented) ctx.open = false; }}>{#if children}{@render children()}{:else}✕{/if}</button>
