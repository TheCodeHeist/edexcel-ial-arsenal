<script lang="ts">
  /* The box, on its own line over the rows, with a magnifier before it. It is the combobox: ↑ ↓ move the active row and
     Enter runs it, unless your own onkeydown handled the key first (e.preventDefault()), which is how a feature adds
     keys of its own (→ for more, ← to go back). `after` goes at the end of the line: a clear button, a key hint. */
  import type { Snippet } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { useCommand } from './context.svelte';

  let { value = $bindable(''), ref = $bindable(), label, onkeydown, after, ...rest }: Omit<HTMLInputAttributes, 'value' | 'role'> & {
    value?: string;
    ref?: HTMLInputElement;
    /** what the box is for, for screen readers */
    label: string;
    after?: Snippet;
  } = $props();
  const ctx = useCommand('Input');

  function keys(e: KeyboardEvent & { currentTarget: EventTarget & HTMLInputElement }) {
    onkeydown?.(e);
    if (e.defaultPrevented || e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ctx.move(ctx.active + (e.key === 'ArrowDown' ? 1 : -1), true); }
    else if (e.key === 'Enter') { e.preventDefault(); ctx.choose(e); }
  }
</script>

<div class="cmd-in">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
  </svg>
  <input bind:this={ref} bind:value type="text" role="combobox" aria-label={label} aria-expanded="true" aria-autocomplete="list"
    aria-controls={ctx.listId} aria-activedescendant={ctx.count ? ctx.itemId(ctx.active) : undefined}
    autocomplete="off" autocapitalize="off" spellcheck="false" {...rest} onkeydown={keys} />
  {@render after?.()}
</div>
