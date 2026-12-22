<script lang="ts">
  /* Input Group (design-system/ui/input-group.md): a field with things inside it: an icon, a bit of text, small
     buttons. The group draws the field (the same pill as Input, from fieldClass()), and its rim and ring follow the
     focus of the input inside. `as="label"` when the whole group should focus the input on a click (a search box);
     a div, the default, when it holds buttons of its own (a stepper). */
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { fieldClass, type FieldSize } from '../input/variants';

  let { as = 'div', size = 'md', mono = false, class: cls = '', children, ...rest }: Omit<HTMLAttributes<HTMLElement>, 'class' | 'children'> & {
    as?: 'div' | 'label';
    size?: FieldSize;
    mono?: boolean;
    class?: string;
    children: Snippet;
  } = $props();
</script>

<svelte:element this={as} class={fieldClass({ size, mono, class: `ui-input-group ${cls}` })} {...rest}>{@render children()}</svelte:element>
