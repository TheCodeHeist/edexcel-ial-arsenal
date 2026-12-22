<script lang="ts">
  /* Textarea (design-system/ui/input.md): several lines to type in, the same field as Input with rounded corners. It
     grows by dragging its corner (resize: vertical). Takes every <textarea> attribute. */
  import type { HTMLTextareaAttributes } from 'svelte/elements';
  import { fieldClass, type FieldSize } from '../input/variants';

  let { value = $bindable(), ref = $bindable(), size = 'md', mono = false, class: cls = '', ...rest }:
    Omit<HTMLTextareaAttributes, 'class'> & { size?: FieldSize; mono?: boolean; class?: string; ref?: HTMLTextAreaElement } = $props();
</script>

<textarea bind:this={ref} bind:value class={fieldClass({ size, mono, class: `ui-textarea ${cls}` })} {...rest}></textarea>
