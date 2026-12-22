<script lang="ts">
  /* Kbd (design-system/ui/kbd.md): one key on the keyboard, as the site writes shortcuts: a small mono keycap. For a
     combination, put the keys side by side (<Kbd>Ctrl</Kbd><Kbd>K</Kbd>). `size="sm"` inside a search box's hint. */
  import type { Snippet } from 'svelte';

  let { size = 'md', class: cls = '', children }: { size?: 'sm' | 'md'; class?: string; children: Snippet } = $props();
</script>

<kbd class={['ui-kbd', size === 'sm' && 'sm', cls].filter(Boolean).join(' ')}>{@render children()}</kbd>
