<script lang="ts">
  /* Input (design-system/ui/input.md): one line to type in. A pill on a solid surface with a hairline rim; the rim
     turns --accent with a soft ring while it has the focus, and --bad when aria-invalid is set. Takes every <input>
     attribute (type, placeholder, inputmode, maxlength…). For a field with an icon, text or buttons inside it (a search box), use ui/input-group. */
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { fieldClass, type FieldSize } from './variants';

  let { value = $bindable(), ref = $bindable(), size = 'md', mono = false, class: cls = '', ...rest }:
    Omit<HTMLInputAttributes, 'size' | 'class'> & {
    /** sm for a tight row (the bank's mark boxes), md (default), lg for a form a finger fills in */
    size?: FieldSize;
    /** monospaced, for numbers and codes */
    mono?: boolean;
    /** a feature's class for its width or place */
    class?: string;
    ref?: HTMLInputElement;
  } = $props();
</script>

<input bind:this={ref} bind:value class={fieldClass({ size, mono, class: cls })} {...rest} />
