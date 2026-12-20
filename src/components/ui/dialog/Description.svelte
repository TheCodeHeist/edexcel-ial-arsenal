<script lang="ts">
  /* One short line under the title saying what the dialog is for. Screen readers read it with the title. */
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { useDialog } from './context.svelte';

  let { class: cls = '', children, ...rest }: HTMLAttributes<HTMLParagraphElement> & { class?: string; children: Snippet } = $props();
  const ctx = useDialog('Description');
  $effect(() => { ctx.hasDescription = true; return () => { ctx.hasDescription = false; }; });
</script>

<p id={ctx.descriptionId} class="ui-dialog-desc {cls}" {...rest}>{@render children()}</p>
