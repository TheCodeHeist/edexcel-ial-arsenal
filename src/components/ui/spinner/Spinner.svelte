<script lang="ts">
  /* Spinner: something is working and we can't say how far along it is (design-system/ui/spinner.md). A ring with a
     gap, turning, in the colour of the text around it, so it sits inside a button ("Marking 3/10 · Stop") or on its
     own. Most spinners sit next to words that already say what's happening, so they're hidden from screen readers;
     give `label` when the spinner is all there is, and it becomes a status that is read out.

     For something whose shape we already know (a box that will hold an answer), use a Skeleton instead. */
  import type { HTMLAttributes } from 'svelte/elements';

  let { size = 'sm', label, class: cls = '', ...rest }: HTMLAttributes<HTMLSpanElement> & {
    /** sm 14px, for inside a button or a line of text; md 20px; lg 28px, for a panel that is loading */
    size?: 'sm' | 'md' | 'lg';
    /** what is loading, read out by screen readers when nothing else on screen says it */
    label?: string;
    class?: string;
  } = $props();
</script>

{#if label}
  <span class="ui-spinner {cls}" data-size={size} role="status" {...rest}><span class="ui-spinner-sr">{label}</span></span>
{:else}
  <span class="ui-spinner {cls}" data-size={size} aria-hidden="true" {...rest}></span>
{/if}
