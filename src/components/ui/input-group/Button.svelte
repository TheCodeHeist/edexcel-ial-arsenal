<script lang="ts">
  /* A small round button inside an Input Group (clear, show, −, +). It needs an aria-label when it shows only a
     symbol. */
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  let { class: cls = '', children, ...rest }: Omit<HTMLButtonAttributes, 'class' | 'children'> & { class?: string; children: Snippet } = $props();
</script>

<button type="button" class="ui-input-group-btn {cls}" {...rest}>{@render children()}</button>
