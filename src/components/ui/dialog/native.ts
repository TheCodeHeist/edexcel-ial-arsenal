/* The sheet form for a dialog that isn't a Svelte <Dialog>: one built in Astro with its own plain-TS behaviour, like
   the contribution form. On a phone it gets exactly what every Dialog gets there (design-system/ui/drawer.md): the
   same engine (sheet.ts), half-way up when it opens, a notch to drag or tap, flick or tap outside to close, and it
   rises while a text field in it has focus.

   The markup needs a window to move (the <dialog> itself is fine) and, for the notch, the same markup Notch.svelte
   draws: <div class="ui-grab" data-drag-handle><button type="button" class="ui-notch" …><i></i></button></div>.
   Anything else marked data-drag-handle (a header) drags it too. The CSS for the dialog's sheet form keys off
   [data-sheet], which this sets while it is in charge. */
import { SheetMotion, dialogSurface, SHEET_SNAPS } from './sheet';

export interface NativeSheet {
  /** slides it up from below the screen to half-way */
  enter(): void;
  /** slides it away; the promise ends when it's out of sight */
  exit(): Promise<void>;
  destroy(): void;
}

/** Takes over moving `box` (inside `dlg`, or `dlg` itself) as a bottom sheet. `onDismiss` runs once it has been
    dragged or flicked away, so the caller can close the dialog. */
export function nativeSheet(dlg: HTMLDialogElement, box: HTMLElement, onDismiss: () => void): NativeSheet {
  let snap = 0;
  dlg.dataset.sheet = '';
  const engine = new SheetMotion(dialogSurface(dlg, box), () => ({
    snapPoints: SHEET_SNAPS, snap, dismissible: true, closeThreshold: 0.3,
    onSnap: (i) => { snap = i; },
    onDismiss,
  }));
  engine.expandWhileTyping((n) => box.contains(n));
  const notch = box.querySelector<HTMLButtonElement>('button.ui-notch');
  const tap = () => engine.cycle();
  const keys = (e: KeyboardEvent) => engine.keys(e);
  notch?.addEventListener('click', tap);
  notch?.addEventListener('keydown', keys);
  return {
    enter() {
      // like every sheet, focus goes to the sheet itself, not its first control: no keyboard pops up and no focus
      // ring sits on the notch until the student does something
      if (!box.hasAttribute('tabindex')) box.tabIndex = -1;
      box.focus({ preventScroll: true });
      engine.enter();
    },
    exit: () => engine.exit(),
    destroy() {
      engine.destroy();
      notch?.removeEventListener('click', tap);
      notch?.removeEventListener('keydown', keys);
      delete dlg.dataset.sheet;
    },
  };
}
