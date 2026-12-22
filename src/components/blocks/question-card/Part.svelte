<script lang="ts">
  /* One part of a question: its crops, then what the page adds under them (topics, the answer box). `hit` marks the
     parts a bank search matched when the whole question is shown. Other attributes pass through. */
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  let { hit = false, children, ...rest }: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class'> & { hit?: boolean; children: Snippet } = $props();
</script>

<div class={hit ? 'part hit' : 'part'} {...rest}>{@render children()}</div>
