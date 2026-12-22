<script lang="ts">
  /* The input inside an Input Group: bare, because the group draws the field. Takes every <input> attribute. */
  import type { HTMLInputAttributes } from 'svelte/elements';

  let { value = $bindable(), ref = $bindable(), class: cls = '', ...rest }: Omit<HTMLInputAttributes, 'class'> & { class?: string; ref?: HTMLInputElement } = $props();
</script>

<input bind:this={ref} bind:value class="ui-input-group-control {cls}" {...rest} />
