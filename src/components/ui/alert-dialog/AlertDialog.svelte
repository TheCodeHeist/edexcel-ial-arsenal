<script lang="ts">
  import { Button } from '../button';
  /* Alert Dialog: stops the student to ask one question before something that can't be taken back, or that takes a
     long time (design-system/ui/alert-dialog.md). It is a Dialog (same window, backdrop, phone sheet and focus
     handling) with a fixed shape: a title, a line or two of why, and two buttons. There is no ✕: Cancel, Escape, a
     tap outside or swiping the sheet away all mean "no".

     Most code calls ask() from ask.ts, which opens one of these and waits for the answer. Use the component itself
     when the question belongs in a Svelte view's markup:
       <AlertDialog bind:open title="Clear the pad?" confirm="Clear" tone="danger" onConfirm={clear} /> */
  import type { Snippet } from 'svelte';
  import * as Dialog from '../dialog';

  let {
    open = $bindable(false), title, description, confirm, cancel = 'Cancel', tone = 'default', onConfirm, onCancel, children,
  }: {
    open?: boolean;
    /** the question, short: "Clear all your answers?" */
    title: string;
    /** what will happen, in a sentence or two */
    description?: string;
    /** the button that goes ahead; say what it does ("Clear answers", "Make the PDF"), never just "OK" */
    confirm: string;
    /** the button that backs out */
    cancel?: string;
    /** 'danger' for losing something: the go-ahead button turns --bad, and focus starts on Cancel */
    tone?: 'default' | 'danger';
    onConfirm?: () => void;
    /** runs for every way of saying no: Cancel, Escape, outside, swipe */
    onCancel?: () => void;
    /** more than a line of text: a list of what goes, say */
    children?: Snippet;
  } = $props();

  function settle(ok: boolean) {
    if (!open) return;
    open = false;
    (ok ? onConfirm : onCancel)?.();
  }
</script>

<!-- the setter runs when the Dialog closes itself (Escape, outside, swipe): that's a no -->
<Dialog.Root bind:open={() => open, (v) => { if (!v) settle(false); }}>
  <Dialog.Content role="alertdialog" size="sm" align="center" class="ui-alert" data-tone={tone}>
    <Dialog.Header close={false} class="ui-alert-head">
      <span class="ui-alert-icon" aria-hidden="true">
        {#if tone === 'danger'}
          <svg viewBox="0 0 24 24"><path d="M12 4.5L21 19.5H3z" /><path d="M12 10v4.2M12 16.9v.1" /></svg>
        {:else}
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.8v.3M12 16.9v.1" /></svg>
        {/if}
      </span>
      <Dialog.Title class="ui-alert-heading">{title}</Dialog.Title>
    </Dialog.Header>
    {#if description || children}
      <Dialog.Body class="ui-alert-body">
        {#if description}<Dialog.Description class="ui-alert-desc">{description}</Dialog.Description>{/if}
        {@render children?.()}
      </Dialog.Body>
    {/if}
    <Dialog.Footer class="ui-alert-footer">
      <Button size="lg" class="ui-alert-no" data-autofocus={tone === 'danger' ? '' : undefined} onclick={() => settle(false)}>{cancel}</Button>
      <Button variant="primary"
          size="lg"
          class="ui-alert-go"
          data-tone={tone}
          data-autofocus={tone === 'danger' ? undefined : ''}
          onclick={() => settle(true)}>{confirm}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
