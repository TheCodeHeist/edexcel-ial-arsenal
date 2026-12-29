/* The sheet form for an overlay that isn't a Svelte <Dialog>: a <dialog> built in Astro with its own plain-TS
   behaviour, like the contribution form, or a Popover on a phone (ui/popover/popover.ts). On a phone it gets exactly what every Dialog gets there (design-system/ui/drawer.md): the
   same engine (sheet.ts), opening where every sheet does (all the way up on a phone), a notch to drag or tap, flick or tap outside to close, and it
   rises while a text field in it has focus.

   The markup needs a window to move (the <dialog> or popover itself is fine) and, for the notch, the same markup
   Notch.svelte draws (NOTCH_HTML): <div class="ui-grab" data-drag-handle><button type="button" class="ui-notch" …><i></i></button></div>.
   Anything else marked data-drag-handle (a header) drags it too. The CSS for the dialog's sheet form keys off
   [data-sheet], which this sets while it is in charge. */
import { SheetMotion, dialogSurface, calmPhoneDrawers, openingSnap, SHEET_SNAPS } from './sheet';

/** The notch, for markup written as a string. Notch.svelte draws the same. */
export const NOTCH_HTML = '<div class="ui-grab" data-drag-handle><button type="button" class="ui-notch" '
  + 'aria-label="Make this taller or shorter (arrow keys)"><i></i></button></div>';

export interface NativeSheet {
  /** slides it up from below the screen to where a sheet opens (openingSnap) */
  enter(): void;
  /** slides it away; the promise ends when it's out of sight */
  exit(): Promise<void>;
  destroy(): void;
}

/** Takes over moving `box` (inside `dlg`, or `dlg` itself) as a bottom sheet. `onDismiss` runs once it has been
    dragged or flicked away, so the caller can close the dialog. */
export function nativeSheet(dlg: HTMLElement, box: HTMLElement, onDismiss: () => void): NativeSheet {
  let snap = 0;
  dlg.dataset.sheet = '';
  const calm = calmPhoneDrawers();
  if (calm) {
    dlg.dataset.syncSheetScrim = '';
    dlg.style.setProperty('--ui-scrim-o', '0');
  }
  const engine = new SheetMotion(dialogSurface(dlg, box, calm), () => ({
    snapPoints: SHEET_SNAPS, snap, dismissible: true, closeThreshold: 0.3,
    modalMotion: calm ? 'calm' : undefined,
    releaseOnDismiss: calm && !(dlg instanceof HTMLDialogElement),
    onSnap: (i) => { snap = i; },
    onDismiss,
  }));
  engine.expandWhileTyping((n) => box.contains(n));
  // listened for on the box, not the notch, so a notch drawn again (a card whose markup is rewritten) still works
  const onNotch = (e: Event) => (e.target as Element | null)?.closest?.('button.ui-notch');
  const tap = (e: MouseEvent) => { if (onNotch(e)) engine.cycle(); };
  const keys = (e: KeyboardEvent) => { if (onNotch(e)) engine.keys(e); };
  box.addEventListener('click', tap);
  box.addEventListener('keydown', keys);
  return {
    enter() {
      // like every sheet, focus goes to the sheet itself, not its first control: no keyboard pops up and no focus
      // ring sits on the notch until the student does something
      if (!box.hasAttribute('tabindex')) box.tabIndex = -1;
      box.focus({ preventScroll: true });
      snap = openingSnap(SHEET_SNAPS);
      engine.enter();
    },
    exit: () => engine.exit(),
    destroy() {
      engine.destroy();
      box.removeEventListener('click', tap);
      box.removeEventListener('keydown', keys);
      delete dlg.dataset.sheet;
      if (calm) delete dlg.dataset.syncSheetScrim;
    },
  };
}
