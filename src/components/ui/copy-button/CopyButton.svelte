<script lang="ts">
  /* Copy Button (design-system/ui/copy-button.md): copies something people will reuse and says so for a moment.
     `look="chip"` (default) is the small mono chip beside a result; any Button variant makes it a full button
     ("Copy link"). `text` can be a function, read at the moment of the click (the page's address). */
  import Button from '../button/Button.svelte';
  import type { ButtonSize, ButtonVariant } from '../button/variants';
  import { copyText } from './copy';

  let { text, label = 'Copy', copied = 'Copied', look = 'chip', size = 'md', ariaLabel, class: cls = '' }: {
    text: string | (() => string);
    /** the words on the button */
    label?: string;
    /** the words for a moment after it worked */
    copied?: string;
    look?: 'chip' | ButtonVariant;
    size?: ButtonSize;
    /** what a screen reader hears, when the words alone don't say what is copied */
    ariaLabel?: string;
    class?: string;
  } = $props();
  let state = $state<'idle' | 'ok' | 'fail'>('idle');
  let timer: ReturnType<typeof setTimeout>;

  async function copy(e: MouseEvent) {
    e.stopPropagation();
    const ok = await copyText(typeof text === 'function' ? text() : text);
    state = ok ? 'ok' : 'fail';
    clearTimeout(timer);
    timer = setTimeout(() => (state = 'idle'), 1600);
  }
  const words = $derived(state === 'ok' ? copied : state === 'fail' ? 'Select the text' : label);
</script>

{#if look === 'chip'}
  <button class={['cpy', state === 'ok' && 'done', cls].filter(Boolean).join(' ')} type="button" aria-label={ariaLabel} onclick={copy}>
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2.5" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></svg>
    <span>{words}</span>
  </button>
{:else}
  <Button variant={look} {size} class={cls} aria-label={ariaLabel} onclick={copy}>{words}</Button>
{/if}
