<script lang="ts">
  /* The button that opens the menu, and what the menu sits beside. A press opens or closes it; ArrowDown, Enter or
     Space opens it on the first item, ArrowUp on the last. A feature's own onclick runs first and can call
     e.preventDefault() to keep the menu shut (InkPad: the first press on the shapes button picks the shape, the
     second opens the menu). */
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { useMenu } from './context.svelte';

  let { class: cls = '', children, onclick, onkeydown, ...rest }: HTMLButtonAttributes & { children: Snippet } = $props();
  const ctx = useMenu('Trigger');
  let el = $state<HTMLButtonElement>();
  $effect(() => { ctx.anchor = el ?? null; });
</script>

<button type="button" class={cls} bind:this={el} aria-haspopup="menu" aria-expanded={ctx.open} aria-controls={ctx.open ? ctx.contentId : undefined} {...rest}
  onclick={(e) => { onclick?.(e); if (!e.defaultPrevented) { ctx.start = 'first'; ctx.open = !ctx.open; } }}
  onkeydown={(e) => {
    onkeydown?.(e);
    if (e.defaultPrevented || ctx.open) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ctx.start = e.key === 'ArrowUp' ? 'last' : 'first'; ctx.open = true; }
  }}>{@render children()}</button>
