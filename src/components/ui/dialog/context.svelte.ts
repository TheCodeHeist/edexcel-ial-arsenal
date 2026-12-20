/* The state a Dialog's parts share (Root sets it, the other parts read it), and the page scroll lock.

   A dialog's parts are separate components so a feature can put them together freely (docs/components.md), so they
   need one place to read "is it open?" and the ids that tie the title and description to the dialog for screen
   readers. The scroll lock counts open dialogs, so closing one of two stacked dialogs doesn't unlock the page. */
import { getContext, setContext } from 'svelte';

export interface DialogContext {
  open: boolean;
  readonly titleId: string;
  readonly descriptionId: string;
  hasTitle: boolean;
  hasDescription: boolean;
}

const KEY = Symbol('ui-dialog');

export function setDialog(ctx: DialogContext) {
  setContext(KEY, ctx);
}

export function useDialog(part: string): DialogContext {
  const ctx = getContext<DialogContext | undefined>(KEY);
  if (!ctx) throw new Error(`<Dialog.${part}> must be inside <Dialog.Root> (or <Drawer.Root>).`);
  return ctx;
}

let locks = 0;

/** Stops the page behind an open dialog from scrolling. Returns the function that lets it scroll again. */
export function lockScroll(): () => void {
  if (locks++ === 0) document.documentElement.classList.add('ui-locked');
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (--locks === 0) document.documentElement.classList.remove('ui-locked');
  };
}

/** True when a dialog should take its bottom-sheet form: always for a Drawer, and for a Dialog on a phone. */
export function sheetForm(kind: 'dialog' | 'drawer'): boolean {
  return kind === 'drawer' || document.documentElement.dataset.surface === 'phone';
}
