/* What every Popover does, in plain TypeScript, so the Svelte parts (Content.svelte) and plain-HTML cards (the
   Kernel copy card in handoff.ts) share it (design-system/ui/popover.md).

   A popover is a small window tied to the button that opened it. It goes in the browser's top layer (the popover
   API), so no scrolling toolbar, card or panel can cut it off, and it needs no z-index.
   - On a wide screen it sits beside its button (under it by default), flips to the other side when there's only room
     there, and stays on the screen; when there's little room it scrolls inside itself. It follows the button when
     the page scrolls or the window changes size.
   - On a phone (data-surface="phone") it becomes the same bottom sheet as every Drawer (native.ts, sheet.ts): half-way
     up, a notch to drag or tap, flick or tap outside to close, and it rises while a text field in it has focus.
   - Escape, or a press anywhere outside it and its button, closes it. Focus goes into it when it opens and back to
     the button when it closes from inside. */
import { nativeSheet, NOTCH_HTML, type NativeSheet } from '../dialog/native';
import { lockScroll } from '../dialog/context.svelte';

export type PopoverSide = 'bottom' | 'top' | 'left' | 'right';
export type PopoverAlign = 'start' | 'center' | 'end';

export interface PopoverOptions {
  /** which side of the button it opens on (it flips when there's only room on the other) */
  side?: PopoverSide;
  /** how it lines up with the button along that side */
  align?: PopoverAlign;
  /** the gap between the button and the popover, in pixels */
  gap?: number;
  /** it closed itself (Escape, a press outside, swiped away): the owner should mark it closed */
  onDismiss: () => void;
  /** a press outside is about to close it. Call e.preventDefault() to keep that press from reaching the page too
      (InkPad: so the tap that closes it doesn't also draw a dot). */
  onOutside?: (e: PointerEvent) => void;
  /** false: stay a small box beside the button on a phone too, instead of the bottom sheet (Dropdown Menu: a short
      list of choices is quicker to tap where it is than in a half-screen sheet) */
  sheet?: boolean;
}

export interface PopoverHandle {
  /** true while it is a bottom sheet */
  readonly sheet: boolean;
  /** places it again, after its content changed size (the desktop form does this by itself on resize) */
  update(): void;
  /** slides or hides it away; the promise ends once it's gone. Focus goes back to the button if it was inside. */
  close(): Promise<void>;
}

const EDGE = 8;
// a close still sliding away: opening the same box again finishes it first, so two sheets never fight over one box
const closing = new WeakMap<HTMLElement, () => void>();
const phone = () => document.documentElement.dataset.surface === 'phone';

/** Stops the click that follows a press (the press already did its job). */
function swallowClick() {
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
  document.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => document.removeEventListener('click', stop, { capture: true }), 700);
}

/** Puts `box` beside `anchor` on the screen. Exported for anything that has to place a box the same way. */
export function placePopover(box: HTMLElement, anchor: Element, side: PopoverSide = 'bottom', align: PopoverAlign = 'start', gap = 6) {
  const r = anchor.getBoundingClientRect();
  const W = document.documentElement.clientWidth, H = innerHeight;
  box.style.maxHeight = '';
  const w = box.offsetWidth;
  let h = box.offsetHeight;
  let s = side;
  if (s === 'bottom' && r.bottom + gap + h > H - EDGE && r.top - gap - h >= EDGE) s = 'top';
  else if (s === 'top' && r.top - gap - h < EDGE && r.bottom + gap + h <= H - EDGE) s = 'bottom';
  else if (s === 'right' && r.right + gap + w > W - EDGE && r.left - gap - w >= EDGE) s = 'left';
  else if (s === 'left' && r.left - gap - w < EDGE && r.right + gap + w <= W - EDGE) s = 'right';
  const along = (lo: number, hi: number, size: number) =>
    align === 'start' ? lo : align === 'end' ? hi - size : (lo + hi) / 2 - size / 2;
  let x: number, y: number;
  if (s === 'bottom' || s === 'top') {
    x = along(r.left, r.right, w);
    if (s === 'bottom') {
      y = r.bottom + gap;
      // not enough room below and not enough above either: scroll inside, and only rise over the button when
      // even that leaves it too short to use
      const room = H - EDGE - y;
      if (h > room) { h = Math.min(h, Math.max(room, Math.min(300, H - 2 * EDGE))); box.style.maxHeight = `${Math.round(h)}px`; }
    } else y = r.top - gap - h;
  } else {
    y = along(r.top, r.bottom, h);
    x = s === 'right' ? r.right + gap : r.left - gap - w;
    if (h > H - 2 * EDGE) { h = H - 2 * EDGE; box.style.maxHeight = `${Math.round(h)}px`; }
  }
  box.style.left = `${Math.round(Math.max(EDGE, Math.min(x, W - w - EDGE)))}px`;
  box.style.top = `${Math.round(Math.max(EDGE, Math.min(y, H - h - EDGE)))}px`;
  box.dataset.side = s;
}

/** Opens `box` as a popover for `anchor`. The box needs the class ui-popover; its notch for the phone form is added
    if it hasn't one. Call close() on the handle to close it from outside. */
export function openPopover(box: HTMLElement, anchor: HTMLElement, opts: PopoverOptions): PopoverHandle {
  const { side = 'bottom', align = 'start', gap = 6 } = opts;
  closing.get(box)?.();
  const cleanup: (() => void)[] = [];
  let sheet: NativeSheet | null = null;
  let done = false;

  if (!box.hasAttribute('popover')) box.popover = 'manual';
  if (!box.hasAttribute('tabindex')) box.tabIndex = -1;
  const asSheet = opts.sheet !== false && phone();
  if (asSheet) box.dataset.sheet = '';   // before it shows, so it never starts in the desktop form
  box.dataset.open = '';
  if (typeof box.showPopover === 'function' && !box.matches(':popover-open')) box.showPopover();

  const dismiss = () => { if (!done) opts.onDismiss(); };
  const place = () => { if (!sheet && !done) placePopover(box, anchor, side, align, gap); };

  if (asSheet) {
    if (!box.querySelector(':scope > .ui-grab')) box.insertAdjacentHTML('afterbegin', NOTCH_HTML);
    sheet = nativeSheet(box, box, dismiss);
    cleanup.push(lockScroll());
    sheet.enter();
  } else {
    box.style.removeProperty('transform');
    const ro = new ResizeObserver(place);
    ro.observe(box);
    addEventListener('scroll', place, true);
    addEventListener('resize', place);
    cleanup.push(() => { ro.disconnect(); removeEventListener('scroll', place, true); removeEventListener('resize', place); });
    place();
    (box.querySelector<HTMLElement>('[data-autofocus]') ?? box).focus({ preventScroll: true });
  }

  // A nested popover (such as the copy card inside Quick Tools) is above its parent.
  // Give its own outside/Escape handlers first use without collapsing both layers.
  const hasOpenChild = () => box.querySelector('.ui-popover[data-open]') !== null;
  // capture: a press outside closes it before anything under the press reacts
  const onPress = (e: PointerEvent) => {
    const t = e.target as Node;
    if (box.contains(t) || anchor.contains(t) || hasOpenChild()) return;
    // a dialog opened from inside it (an Alert Dialog asking about a choice made here) or a toast is above it, not
    // outside it: presses there are theirs, and the popover waits underneath
    if ((t as Element).closest?.('dialog[open], .ui-toaster')) return;
    opts.onOutside?.(e);
    // A sheet's dimmed backdrop doesn't catch taps the way a dialog's does (a popover's ::backdrop lets them
    // through), so the tap that closes a sheet is stopped here: it only closes, and never opens a link under it.
    // On a wide screen the press goes on, so a click on another button works first time.
    if (sheet) { e.preventDefault(); e.stopPropagation(); swallowClick(); }
    dismiss();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented || hasOpenChild()) return;
    e.preventDefault();
    dismiss();
  };
  document.addEventListener('pointerdown', onPress, true);
  document.addEventListener('keydown', onKey);
  cleanup.push(() => { document.removeEventListener('pointerdown', onPress, true); document.removeEventListener('keydown', onKey); });

  return {
    get sheet() { return !!sheet; },
    update: place,
    async close() {
      if (done) return;
      done = true;
      const hadFocus = box.contains(document.activeElement);
      cleanup.forEach((f) => f());
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        closing.delete(box);
        sheet?.destroy();
        if (typeof box.hidePopover === 'function' && box.matches(':popover-open')) box.hidePopover();
        delete box.dataset.open;
        delete box.dataset.side;
        box.style.removeProperty('max-height');
        if (hadFocus && anchor.isConnected) anchor.focus({ preventScroll: true });
      };
      closing.set(box, finish);
      if (sheet) await sheet.exit();
      finish();
    },
  };
}
