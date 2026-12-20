<script lang="ts">
  /* The dialog's top row: the title on the left, then any extra buttons, then Close. On a phone it is also where the
     sheet can be dragged down from. The short form <Dialog.Header title="…" eyebrow="…" /> covers most dialogs;
     pass children instead to lay the left side out yourself. close={false} leaves out the Close button. */
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import Title from './Title.svelte';
  import Close from './Close.svelte';

  let { title, eyebrow, close = true, closeLabel, actions, class: cls = '', children, ...rest }: Omit<HTMLAttributes<HTMLElement>, 'title'> & {
    title?: string;
    eyebrow?: string;
    close?: boolean;
    /** what the Close button says to a screen reader, if "Close" isn't clear enough */
    closeLabel?: string;
    /** extra buttons shown before Close */
    actions?: Snippet;
    class?: string;
    children?: Snippet;
  } = $props();
</script>

<header class="ui-dialog-header {cls}" data-drag-handle {...rest}>
  {#if children}{@render children()}{:else if title}<Title {eyebrow}>{title}</Title>{/if}
  {#if actions || close}
    <div class="ui-dialog-actions">
      {@render actions?.()}
      {#if close}<Close label={closeLabel} />{/if}
    </div>
  {/if}
</header>
