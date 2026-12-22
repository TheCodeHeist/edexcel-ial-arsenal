<script lang="ts">
  /* Toggle (design-system/ui/toggle.md): one chip that is on or off, with aria-pressed. It is controlled: it shows
     `pressed` and never flips itself, so a chip that stays on when pressed again ("All") can't drift out of step.
     Use `onPressedChange(next)`, or your own onclick. For "pick one of these" use Toggle Group instead. */
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { toggleClass } from './variants';

  let { pressed = false, onPressedChange, class: cls = '', children, ref = $bindable(null), onclick, ...rest }:
    Omit<HTMLButtonAttributes, 'class' | 'children' | 'aria-pressed'> & {
    pressed?: boolean;
    /** called with the state it should change to */
    onPressedChange?: (next: boolean) => void;
    /** a family colour for the on state (t-redox, t-accent …), or a feature's layout class */
    class?: string;
    children?: Snippet;
    ref?: HTMLButtonElement | null;
  } = $props();
</script>

<button type="button" class={toggleClass(cls)} aria-pressed={pressed} bind:this={ref} {...rest}
  onclick={(e) => { onclick?.(e); if (!e.defaultPrevented) onPressedChange?.(!pressed); }}>{@render children?.()}</button>
