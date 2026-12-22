<script lang="ts">
  /* Question card (design-system/ui/question-card.md): one exam question as printed, in a surface card. The class
     names stay what the page scripts look for (.qcard, and .on for the one question a paged view shows), so the
     question tree, resume, Kernel and the crop zoom find it. Other attributes (id, data-kq) pass through. */
  import type { Snippet } from 'svelte';
  import type { HTMLLiAttributes } from 'svelte/elements';
  import { cardClass } from '../../ui/card/variants';

  let { on = false, class: cls = '', children, ...rest }: Omit<HTMLLiAttributes, 'class' | 'children'> & {
    /** the question a paged view is showing (the redesign shows one at a time) */
    on?: boolean;
    class?: string;
    children: Snippet;
  } = $props();
</script>

<li class={cardClass({ class: ['qcard', on && 'on', cls].filter(Boolean).join(' ') })} {...rest}>{@render children()}</li>
