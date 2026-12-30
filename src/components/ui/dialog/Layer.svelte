<script lang="ts">
  /* A native modal layer for a surface that already lives in the page, such as
     an in-place control that grows into its editor. Ordinary dialogs should use
     Content; this part keeps the exact same mounted surface across the handoff. */
  import { tick, type Snippet } from 'svelte';
  import { lockScroll } from './context.svelte';

  let { open, exiting = false, label, initialFocus = null, returnFocus = null,
    dismissible = true, onDismiss, children }: {
    open: boolean;
    /** Keep the surface painting its own exit after releasing native interaction. */
    exiting?: boolean;
    label: string;
    initialFocus?: HTMLElement | null;
    returnFocus?: HTMLElement | null;
    dismissible?: boolean;
    onDismiss: () => void;
    children: Snippet;
  } = $props();

  let dialog = $state<HTMLDialogElement>();
  let host = $state<HTMLDivElement>();
  let unlock: (() => void) | null = null;
  let back: HTMLElement | null = null;
  let pendingReturn: HTMLElement | null = null;
  let frame = 0;
  let downOnBackdrop = false;

  const dismiss = () => { if (dismissible) onDismiss(); };

  function restoreHost() {
    if (dialog && host && dialog.contains(host)) dialog.before(host);
    if (dialog) {
      delete dialog.dataset.exitVisual;
      dialog.inert = false;
      dialog.removeAttribute('aria-hidden');
    }
    // A launcher inside the persistent host cannot regain focus while the
    // inert visual exit is still in the old dialog. Don't steal focus if a
    // user has already moved on to an interactive page control.
    const target = pendingReturn;
    pendingReturn = null;
    if (target?.isConnected && (document.activeElement === document.body || document.activeElement === dialog)) {
      target.focus({ preventScroll: true });
    }
  }

  function release() {
    cancelAnimationFrame(frame);
    unlock?.();
    unlock = null;
    if (dialog?.open) dialog.close();
    const target = back;
    back = null;
    if (target?.isConnected) {
      if (dialog?.contains(target)) pendingReturn = target;
      else target.focus({ preventScroll: true });
    }
  }

  $effect(() => {
    const dlg = dialog, surface = host;
    if (!dlg || !surface) return;
    if (open) {
      if (dlg.open) return;
      pendingReturn = null;
      back = returnFocus ?? (document.activeElement as HTMLElement | null);
      delete dlg.dataset.exitVisual;
      dlg.inert = false;
      dlg.removeAttribute('aria-hidden');
      if (!dlg.contains(surface)) dlg.append(surface);
      dlg.style.setProperty('--ui-scrim-o', '0');
      dlg.showModal();
      unlock = lockScroll();
      // Establish the transparent first frame before starting the shared fade.
      dlg.getBoundingClientRect();
      frame = requestAnimationFrame(() => dlg.style.setProperty('--ui-scrim-o', '1'));
      void tick().then(() => {
        if (dlg.open && initialFocus?.isConnected && dlg.contains(initialFocus)) {
          initialFocus.focus({ preventScroll: true });
        }
      });
    } else {
      if (dlg.open) {
        if (exiting) {
          dlg.dataset.exitVisual = '';
          dlg.inert = true;
          dlg.setAttribute('aria-hidden', 'true');
        }
        dlg.style.setProperty('--ui-scrim-o', '0');
        release();
      }
      if (!exiting) restoreHost();
    }
  });

  $effect(() => () => {
    release();
    restoreHost();
  });

  function cancel(e: Event) {
    e.preventDefault();
    dismiss();
  }
  function escape(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
    e.preventDefault();
    dismiss();
  }
</script>

<div class="ui-dialog-layer-host" bind:this={host}>{@render children()}</div>
<!-- Native showModal() owns focus containment and the inert page. The host
     moves inside this same component, never becoming a second copy of its controls. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog class="ui-dialog ui-dialog-layer" bind:this={dialog} aria-label={label}
  oncancel={cancel} onkeydown={escape}
  onclose={() => { if (!dialog?.open && open) onDismiss(); }}
  onpointerdown={e => { downOnBackdrop = e.target === dialog; }}
  onclick={e => { if (downOnBackdrop && e.target === dialog) dismiss(); downOnBackdrop = false; }}>
</dialog>
