/* Toast: a short note that something happened (design-system/ui/toast.md). It never blocks the page. With an
   action ("Undo") it is how the site lets a student take back what they just did, instead of asking "Are you sure?"
   first. Plain TS, so Svelte islands, Astro scripts and lib code all call the same function:

     import { toast } from '../ui/toast';
     toast('Pad cleared.', { action: { label: 'Undo', run: undo } });

   Underneath is svelte-sonner (stacking, swipe to dismiss, timers that stop while the pointer or focus is on a toast
   and while the tab is hidden, a polite live region). This file is the site's own front to it, so features never
   import sonner themselves and the look stays ours (toast.css). What it adds:
   - the region is mounted once, the first time a toast is shown, into a top-layer element outside <body>: a soft
     page swap (src/lib/softnav.ts) leaves it alone, and it shows above any dialog or popover opened before it;
   - toasts sit above whatever is fixed to the bottom of the screen (the phone's tab bar, or anything marked
     data-toast-avoid), and come from the top in the labs;
   - a page swap takes away toasts about the page that was left, unless they were made with `keep`. */
import { toast as sonner } from 'svelte-sonner';
import { place } from './place.svelte';

export interface ToastAction {
  /** the button's words: "Undo", "Refresh" */
  label: string;
  /** what the button does; the toast closes after it runs */
  run?: () => void;
}

export interface ToastOptions {
  /** a second, quieter line under the message */
  description?: string;
  /** the main button. A toast with an action stays up longer (8 s), so there's time to press it. */
  action?: ToastAction;
  /** a quieter second button that only closes it ("Later"), with something to run if needed */
  cancel?: ToastAction;
  /** how long it stays, in ms; Infinity stays until a button or a swipe closes it. Defaults: 4 s, or 8 s with an
      action, longer for long text. */
  duration?: number;
  /** 'good' for a success worth marking, 'bad' for something that went wrong, 'info' for a hint. Its icon follows;
      a toast with Undo and no tone gets the undo arrow. */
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

let layer: HTMLElement | null = null;
let n = 0;
/** ids of the toasts showing now, and whether each stays across a page swap */
const showing = new Map<string, boolean>();

function ensureLayer(): HTMLElement {
  if (layer?.isConnected) return layer;
  const el = document.createElement('div');
  el.className = 'ui-toaster';
  el.popover = 'manual';
  // outside <body>, which the soft navigation swaps
  document.documentElement.append(el);
  layer = el;
  void Promise.all([import('svelte'), import('./Toaster.svelte')]).then(([{ mount }, { default: Toaster }]) => mount(Toaster, { target: el }));
  // a soft page swap: what was said about the old page goes (its Undo would act on a page that's gone)
  document.addEventListener('astro:after-swap', () => {
    for (const [id, keep] of showing) if (!keep) sonner.dismiss(id);
  });
  return el;
}

/** Raises the region to the top of the top layer (above a dialog opened since) and measures where it should sit. */
function raise(el: HTMLElement) {
  try { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } catch { /* no popover API: it still shows, under a modal */ }
  place.top = !!document.body?.classList.contains('sim');
  let px = 0;
  for (const node of document.querySelectorAll<HTMLElement>('.app-tabbar, [data-toast-avoid]')) {
    const b = node.getBoundingClientRect();
    if (!b.height || b.bottom < innerHeight - 4 || getComputedStyle(node).visibility === 'hidden') continue;
    px = Math.max(px, innerHeight - b.top);
  }
  place.lift = Math.round(px);
}

/** Shows a toast. Returns a handle to take it away early. */
export function toast(message: string, opts: ToastOptions = {}): ToastHandle {
  if (typeof document === 'undefined') return { dismiss() {} };
  raise(ensureLayer());
  const id = opts.id ?? `t${++n}`;
  const words = message.length + (opts.description?.length ?? 0);
  const duration = opts.duration ?? Math.max(opts.action ? 8000 : 4000, 1500 + words * 55);
  let closed = false;
  const gone = () => {
    showing.delete(id);
    // the region leaves the top layer once the last toast has finished leaving (sonner's exit takes 400ms)
    setTimeout(() => { if (!showing.size) { try { layer?.hidePopover(); } catch { /* already hidden */ } } }, 450);
    if (!closed) { closed = true; opts.onClose?.(); }
  };
  // sonner closes the toast after a button runs but doesn't count that as a dismissal, so say it's gone here
  const button = (a?: ToastAction) => a && { label: a.label, onClick: () => { a.run?.(); gone(); } };
  const data = {
    id, duration, description: opts.description,
    action: button(opts.action), cancel: button(opts.cancel),
    onDismiss: gone, onAutoClose: gone,
  };
  showing.set(id, !!opts.keep);
  const undo = !opts.tone && opts.action && /^undo$/i.test(opts.action.label);
  if (opts.tone === 'good') sonner.success(message, data);
  else if (opts.tone === 'bad') sonner.error(message, data);
  else if (undo) sonner.warning(message, data);       // the undo arrow; see Toaster.svelte
  else sonner.info(message, data);
  return { dismiss: () => sonner.dismiss(id) };
}

/** Takes every toast away. */
export function dismissAll() {
  sonner.dismiss();
}
