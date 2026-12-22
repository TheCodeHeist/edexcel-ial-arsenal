<script lang="ts">
  /* One choice in a Radio Group: a round bubble. Empty, it shows a dot when chosen; with a letter or number inside
     (an MCQ's A-D), the bubble fills. tone marks it after marking: good (the right answer) or bad (a wrong pick).
     lg is the size to tap on a phone (the MCQ answer). */
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { untrack } from 'svelte';
  import { getRadio } from './context';

  let { value, size = 'md', tone, class: cls = '', children, ...rest }: Omit<HTMLButtonAttributes, 'class' | 'children' | 'value' | 'role'> & {
    value: string;
    size?: 'md' | 'lg';
    tone?: 'good' | 'bad';
    class?: string;
    children?: Snippet;
  } = $props();

  const g = getRadio();
  g.register(untrack(() => value));   // its place in the order is set once, when it first appears
  const on = $derived(g.value === value);
  const stop = $derived(on || (g.value === undefined && g.first === value));
</script>

<button type="button" role="radio" aria-checked={on} data-value={value} tabindex={stop ? 0 : -1}
  class="ui-radio {size === 'lg' ? 'lg' : ''} {tone ? `tone-${tone}` : ''} {cls}" onclick={() => g.select(value, true)} {...rest}>{@render children?.()}</button>
