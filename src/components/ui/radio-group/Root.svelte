<script lang="ts">
  /* Radio Group (design-system/ui/radio-group.md): pick one of a few, where the choice is an answer or a value (the
     MCQ letters), not a view or a filter (that's Toggle Group). One Tab stop: the arrow keys move and choose, and
     typing an item's first letter jumps to it (A-D on an MCQ). */
  import type { Snippet } from 'svelte';
  import { setRadio } from './context';

  let { value = $bindable(), onValueChange, deselectable = false, label, class: cls = '', children }: {
    value?: string;
    onValueChange?: (v: string | undefined) => void;
    /** choosing the chosen one again clears it (an MCQ answer you want to take back) */
    deselectable?: boolean;
    /** what is being chosen, for screen readers */
    label: string;
    class?: string;
    children: Snippet;
  } = $props();

  function select(v: string, click = false) {
    if (v === value) { if (!(click && deselectable)) return; value = undefined; onValueChange?.(undefined); return; }
    value = v; onValueChange?.(v);
  }
  // the items in the order they appear: until something is chosen, the first one is the group's Tab stop
  const order: string[] = [];
  setRadio({ get value() { return value; }, get first() { return order[0]; }, select, register: (v) => { if (!order.includes(v)) order.push(v); } });

  function keys(e: KeyboardEvent) {
    const items = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')];
    if (!items.length) return;
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    let next: HTMLButtonElement | undefined;
    if (step) {
      const at = items.findIndex((b) => b.getAttribute('aria-checked') === 'true');
      next = items[((at < 0 ? (step > 0 ? -1 : 0) : at) + step + items.length) % items.length];
    } else if (e.key.length === 1 && /\S/.test(e.key)) {
      next = items.find((b) => (b.dataset.value ?? '').toLowerCase().startsWith(e.key.toLowerCase()));
    }
    if (!next) return;
    e.preventDefault();
    select(next.dataset.value!);
    next.focus();
  }
</script>

<div role="radiogroup" aria-label={label} class="ui-radio-group {cls}" tabindex="-1" onkeydown={keys}>{@render children()}</div>
