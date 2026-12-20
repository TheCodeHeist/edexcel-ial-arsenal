<script lang="ts">
  /* The button that opens the dialog. Give it the look with a class (a Button primitive will take over that job). */
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { useDialog } from './context.svelte';

  let { class: cls = '', children, onclick, ...rest }: HTMLButtonAttributes & { children: Snippet } = $props();
  const ctx = useDialog('Trigger');
</script>

<button type="button" class={cls} aria-haspopup="dialog" aria-expanded={ctx.open} {...rest}
  onclick={(e) => { onclick?.(e); if (!e.defaultPrevented) ctx.open = true; }}>{@render children()}</button>
