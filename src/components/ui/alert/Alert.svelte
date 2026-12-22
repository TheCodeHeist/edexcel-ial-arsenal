<script lang="ts">
  /* Alert (design-system/ui/alert.md): something the student should notice that isn't a dialog. The box has an icon
     and an optional bold lead (`title`), then the words; `inline` is a single tinted line. Errors that appear after
     an action want role="alert"; quieter news role="status". Other attributes pass through. */
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { alertClass, type AlertTone, type AlertVariant } from './variants';

  let { tone = 'warn', variant = 'box', title, class: cls = '', children, ...rest }: Omit<HTMLAttributes<HTMLParagraphElement>, 'class' | 'children' | 'title'> & {
    tone?: AlertTone;
    variant?: AlertVariant;
    title?: string;
    class?: string;
    children?: Snippet;
  } = $props();
</script>

{#if variant === 'inline'}
  <p class={alertClass({ tone, variant, class: cls })} {...rest}>{#if title}<b>{title}</b> {/if}{@render children?.()}</p>
{:else}
  <p class={alertClass({ tone, variant, class: cls })} {...rest}><span class="bang" aria-hidden="true">{tone === 'info' ? 'i' : tone === 'good' ? '✓' : '!'}</span><span>{#if title}<b>{title}</b> {/if}{@render children?.()}</span></p>
{/if}
