<script lang="ts">
  /* Something inside an Input Group beside the input: an icon (decorative, hidden from screen readers), a unit or
     total ("/ 5"), or InputGroup.Button. Put it before or after the Input in the markup; that's where it shows. */
  import type { Snippet } from 'svelte';

  let { class: cls = '', children }: { class?: string; children: Snippet } = $props();
</script>

<span class="ui-input-group-addon {cls}">{@render children()}</span>
