<script lang="ts">
  /* Skeleton: a soft placeholder in the shape of what is about to appear (design-system/ui/skeleton.md), so the page
     doesn't jump when it arrives and the student can see where it will be. A shimmer passes over it slowly.

     <Skeleton h="120px" />            one block (an answer box, a picture)
     <Skeleton lines={3} />            lines of text, the last one shorter
     <Skeleton w="40%" h="14px" />     one line of a given width

     The whole thing is one status for screen readers, with `label` ("Loading your answer") read out; the shapes
     themselves are hidden. Use it where the shape is known; for "working on it" with no shape, use a Spinner. */
  import type { HTMLAttributes } from 'svelte/elements';

  let { w = '100%', h, lines = 0, r, label = 'Loading', class: cls = '', ...rest }: HTMLAttributes<HTMLDivElement> & {
    w?: string;
    /** a block's height; leave it out with `lines` */
    h?: string;
    /** this many lines of text instead of one block */
    lines?: number;
    /** corner radius; a block defaults to --r-md, a line to a pill */
    r?: string;
    label?: string;
    class?: string;
  } = $props();
</script>

<div class="ui-skeleton {cls}" role="status" aria-label={label} style:width={w} {...rest}>
  {#if lines > 0}
    {#each { length: lines }, i (i)}
      <span class="ui-skeleton-bone" data-line style:width={i === lines - 1 && lines > 1 ? '62%' : undefined} style:border-radius={r}></span>
    {/each}
  {:else}
    <span class="ui-skeleton-bone" style:height={h ?? '1em'} style:border-radius={r}></span>
  {/if}
</div>
