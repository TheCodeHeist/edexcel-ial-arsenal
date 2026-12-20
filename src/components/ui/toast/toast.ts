/* Toast: a short note at the bottom of the screen that something happened (design-system/ui/toast.md). It never
   blocks the page. With an action ("Undo") it is how the site lets a student take back what they just did, instead
   of asking "Are you sure?" first.

   One region holds every toast. It is made the first time a toast is shown and lives in the browser's top layer
   (the popover API), so no bar, card or panel can cover it and it needs no z-index. Plain TS, so Svelte islands,
   Astro scripts and lib code all call the same function:

     import { toast } from '../ui/toast';
     toast('Pad cleared.', { action: { label: 'Undo', run: undo } });

   What it does, once, for everyone:
   - it sits above whatever is fixed to the bottom of the screen (the phone's tab bar, a pen toolbar): anything
     marked data-toast-avoid that is there when the toast appears;
   - its timer stops while the pointer is over it, while focus is in it, and while the tab is hidden;
   - screen readers hear it (the region is a polite live region), and its buttons are real buttons;
   - a swipe sideways or Escape (focus inside) dismisses it; with reduced motion it just appears and goes;
   - a soft page swap (src/lib/softnav.ts) takes away toasts about the page that was left, unless they are kept. */

export interface ToastAction {
  /** the button's words: "Undo", "Refresh" */
  label: string;
  /** what the button does; the toast closes after it runs */
  run?: () => void;
}

export interface ToastOptions {
  /** the main button. A toast with an action stays up longer (8 s), so there's time to press it. */
  action?: ToastAction;
  /** a quieter second button that only closes it ("Later"), with something to run if needed */
  cancel?: ToastAction;
  /** how long it stays, in ms; Infinity stays until a button or a swipe closes it. Defaults: 4 s, or 8 s with an
      action, longer for long text. */
  duration?: number;
  /** 'bad' for something that went wrong (the text turns --bad); 'good' for a success worth marking */
  tone?: 'info' | 'good' | 'bad';
  /** a toast with the same id replaces the one already showing, instead of stacking (repeated hints) */
  id?: string;
  /** stays when the page changes under it: only for news about the whole site (an update) */
  keep?: boolean;
  /** runs once when it goes, however it goes */
  onClose?: () => void;
}

export interface ToastHandle {
  dismiss(): void;
}

interface Live {
  el: HTMLLIElement;
  id?: string;
  keep: boolean;
  left: number;
  started: number;
  timer?: ReturnType<typeof setTimeout>;
  done: boolean;
  onClose?: () => void;
}

/** At most this many show at once; the oldest goes first. */
const MAX = 3;
let region: HTMLOListElement | null = null;
const live: Live[] = [];
let paused = false;

const reduced = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

function ensureRegion(): HTMLOListElement {
  if (region?.isConnected) return region;
  const r = document.createElement('ol');
  r.className = 'ui-toaster';
  r.setAttribute('aria-label', 'Notifications');
  r.setAttribute('aria-live', 'polite');
  r.setAttribute('aria-relevant', 'additions');
  r.popover = 'manual';
  const hold = () => { paused = true; stopAll(); };
  const go = () => { if (!r.matches(':hover') && !r.contains(document.activeElement)) { paused = false; startAll(); } };
  r.addEventListener('pointerenter', hold);
  r.addEventListener('pointerleave', go);
  r.addEventListener('focusin', hold);
  r.addEventListener('focusout', () => setTimeout(go));
  r.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const t = live.find((x) => x.el.contains(e.target as Node));
    if (t) { e.preventDefault(); remove(t); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAll(); else if (!paused) startAll();
  });
  // a soft page swap: what was said about the old page goes (its Undo would act on a page that's gone)
  document.addEventListener('astro:after-swap', () => {
    for (const t of live.filter((x) => !x.keep)) remove(t);
    paused = false;
  });
  // outside <body>, which the soft navigation swaps
  document.documentElement.append(r);
  region = r;
  return r;
}

function show(r: HTMLOListElement) {
  lift(r);
  // shown again each time, so it's the newest thing in the top layer: above a dialog or popover opened since
  try { if (r.matches(':popover-open')) r.hidePopover(); r.showPopover(); } catch { /* no popover API: fixed CSS still places it */ }
}

/** Keeps the toasts clear of whatever is fixed to the bottom of the screen right now. */
function lift(r: HTMLElement) {
  let px = 0;
  for (const n of document.querySelectorAll<HTMLElement>('.app-tabbar, [data-toast-avoid]')) {
    const b = n.getBoundingClientRect();
    if (!b.height || b.bottom < innerHeight - 4 || getComputedStyle(n).visibility === 'hidden') continue;
    px = Math.max(px, innerHeight - b.top);
  }
  r.style.setProperty('--ui-toast-lift', `${Math.round(px)}px`);
}

function startAll() { for (const t of live) start(t); }
function stopAll() { for (const t of live) stop(t); }
function start(t: Live) {
  if (t.done || t.timer || paused || document.hidden || !Number.isFinite(t.left)) return;
  t.started = Date.now();
  t.timer = setTimeout(() => remove(t), t.left);
}
function stop(t: Live) {
  if (!t.timer) return;
  clearTimeout(t.timer);
  t.timer = undefined;
  t.left = Math.max(1200, t.left - (Date.now() - t.started));
}

/** Takes a toast away: it fades, or goes at once when another is taking its place (no two of the same hint). */
function remove(t: Live, now = false) {
  if (t.done) return;
  t.done = true;
  clearTimeout(t.timer);
  const i = live.indexOf(t);
  if (i >= 0) live.splice(i, 1);
  t.onClose?.();
  const gone = () => {
    t.el.remove();
    if (!live.length && region?.matches(':popover-open')) {
      try { region.hidePopover(); } catch { /* already gone */ }
    }
  };
  if (now || reduced() || !t.el.isConnected) return gone();
  t.el.animate([{ opacity: 1, transform: getComputedStyle(t.el).transform }, { opacity: 0, transform: 'translateY(8px) scale(.97)' }],
    { duration: 160, easing: 'ease-in', fill: 'forwards' }).finished.then(gone, gone);
}

/* Drag sideways to throw it away. A short drag springs back; a press on a button is left alone. */
function swipe(t: Live) {
  let x0 = 0, dx = 0, id = -1;
  t.el.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button') || e.button !== 0) return;
    id = e.pointerId; x0 = e.clientX; dx = 0;
    t.el.setPointerCapture(id);
  });
  t.el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    dx = e.clientX - x0;
    t.el.style.transform = `translateX(${dx}px)`;
    t.el.style.opacity = String(Math.max(0.2, 1 - Math.abs(dx) / 240));
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1;
    if (Math.abs(dx) > 70) { remove(t); return; }
    t.el.style.transform = ''; t.el.style.opacity = '';
  };
  t.el.addEventListener('pointerup', end);
  t.el.addEventListener('pointercancel', end);
}

function button(t: Live, a: ToastAction, cls: string) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = a.label;
  b.addEventListener('click', () => { remove(t); a.run?.(); });
  return b;
}

/** Shows a toast. Returns a handle to take it away early. */
export function toast(message: string, opts: ToastOptions = {}): ToastHandle {
  if (typeof document === 'undefined') return { dismiss() {} };
  const r = ensureRegion();
  if (opts.id) for (const old of live.filter((x) => x.id === opts.id)) remove(old, true);
  while (live.length >= MAX) remove(live[0]);

  const el = document.createElement('li');
  el.className = 'ui-toast';
  if (opts.tone && opts.tone !== 'info') el.dataset.tone = opts.tone;
  const text = document.createElement('p');
  text.className = 'ui-toast-text';
  text.textContent = message;
  el.append(text);

  const base = opts.action ? 8000 : 4000;
  const t: Live = {
    el, id: opts.id, keep: !!opts.keep, onClose: opts.onClose, started: 0, done: false,
    left: opts.duration ?? Math.max(base, 1500 + message.length * 55),
  };
  if (opts.action || opts.cancel) {
    const row = document.createElement('div');
    row.className = 'ui-toast-actions';
    if (opts.cancel) row.append(button(t, opts.cancel, 'ui-toast-cancel'));
    if (opts.action) row.append(button(t, opts.action, 'ui-toast-action'));
    el.append(row);
  }
  swipe(t);
  live.push(t);
  show(r);
  // added a frame after the region exists, so a screen reader that only just met the live region still reads it
  requestAnimationFrame(() => { if (!t.done) { r.append(el); start(t); } });
  return { dismiss: () => remove(t) };
}

/** Takes every toast away. */
export function dismissAll() {
  for (const t of [...live]) remove(t);
}
