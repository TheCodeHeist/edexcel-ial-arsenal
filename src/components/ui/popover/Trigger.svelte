<script lang="ts">
  /* The button that opens and closes the popover. It is also what the popover sits beside. Give it the look with a
     class (a Button primitive will take over that job). */
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { usePopover } from './context.svelte';

  let { class: cls = '', children, onclick, ...rest }: HTMLButtonAttributes & { children: Snippet } = $props();
  const ctx = usePopover('Trigger');
  let el = $state<HTMLButtonElement>();
  $effect(() => { ctx.anchor = el ?? null; });
</script>

<button type="button" class={cls} bind:this={el} aria-haspopup="dialog" aria-expanded={ctx.open} aria-controls={ctx.open ? ctx.contentId : undefined} {...rest}
  onclick={(e) => { onclick?.(e); if (!e.defaultPrevented) ctx.open = !ctx.open; }}>{@render children()}</button>
