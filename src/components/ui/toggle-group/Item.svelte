<script lang="ts">
  /* One choice in a Toggle Group. In the chips look it is a Toggle chip; `class` can give it a family colour.
     An `onclick` runs first; calling e.preventDefault() in it keeps the choice where it is, for a choice that can be
     cancelled (switching the site's layout asks first), so the group only moves once the feature says so. */
  import type { Snippet } from 'svelte';
  import { useGroup } from './context.svelte';
  import { toggleClass } from '../toggle/variants';

  let { value, class: cls = '', label, title, disabled = false, onclick, children }: {
    value: unknown;
    class?: string;
    /** the name for screen readers, when the words shown are shortened or an icon */
    label?: string;
    title?: string;
    disabled?: boolean;
    onclick?: (e: MouseEvent) => void;
    children: Snippet;
  } = $props();
  const ctx = useGroup();
</script>

<button type="button" class={ctx.look === 'chips' ? toggleClass(cls) : cls || undefined} aria-pressed={ctx.value === value}
  aria-label={label} {title} {disabled} onclick={(e) => { onclick?.(e); if (!e.defaultPrevented) ctx.select(value, e); }}>{@render children()}</button>
