/* Sidebar (design-system/ui/sidebar.md): what every window docked beside the page shares, so they all behave alike.
   On the redesigned pages two windows can dock: the question list on the left (papers/explorerDock.ts) and, on the
   right, Kernel or the formula booklet (lib/ui/sideWindow.svelte.ts). Each keeps its own choices; this file is the rest:
   - roomFor(edge): whether there's room to dock on that edge here (one rule, both widths in one place);
   - dock(attr, on): turns the <html> attribute that makes the page give way on or off. Docking turns the canvas into
     the page's scroller (flat.css), so the reading position is carried across;
   - lineUp(prop): keeps the window's top level with the canvas's, below the contribute ribbon if it's showing;
   - resizer(): dragging the gutter or pressing the arrow keys on it (<Sidebar.Resize>). */
export type Edge = 'left' | 'right';

/** The narrowest window that docks on each edge. The right needs more: its window is wider, and with the question
    list docked too the page still needs room to read. Also used before first paint, in boot-site.js and explorerBoot.ts. */
export const DOCK_MIN = { left: 1024, right: 1100 } as const;

const root = () => document.documentElement;

/** Whether a window can dock on `edge`: the redesign, on a desktop, in a window wide enough. */
export function roomFor(edge: Edge): boolean {
  const r = root();
  return r.dataset.ui === 'flat' && r.dataset.surface === 'desktop' && innerWidth >= DOCK_MIN[edge];
}

const canvas = () => document.querySelector<HTMLElement>('.flat .canvas');
const scrolls = (c: HTMLElement | null) => !!c && getComputedStyle(c).overflowY === 'auto';

/** Sets <html `attr`> on or off, keeping the reading position if that swaps the page's scroller (the window and the
    canvas). Only when the scroller really changes: the other edge's window may already have made the canvas scroll. */
export function dock(attr: string, on: boolean) {
  const r = root();
  if (on === r.hasAttribute(attr)) return;
  const c = canvas();
  const before = scrolls(c);
  const y = before ? c!.scrollTop : scrollY;
  r.toggleAttribute(attr, on);
  const now = scrolls(c);
  if (now !== before) { if (now) c!.scrollTop = y; else scrollTo(0, y); }
}

/** Keeps the CSS property `prop` on <html> at the canvas's top edge, for a docked window to start level with it.
    Returns a cleanup. */
export function lineUp(prop: string): () => void {
  const c = canvas();
  if (!c) return () => {};
  const place = () => root().style.setProperty(prop, `${c.getBoundingClientRect().top}px`);
  place();
  const ro = new ResizeObserver(place);
  ro.observe(c);
  return () => ro.disconnect();
}

export interface Resizer {
  /** For the handle's pointerdown. */
  drag: (e: PointerEvent, handle?: HTMLElement) => void;
  /** For the handle's keydown: ← and → by 24px, with Shift by 80px. */
  key: (e: KeyboardEvent) => void;
}

/** Resizing a docked window by its gutter. `edge` is the side of the page the window sits on, so the gutter is on its
    other side, and the arrow pointing away from the window makes it wider. `set` gets each width while dragging (clamp
    it there); `done` once the drag or key press is over, to keep the width the window really got. */
export function resizer(o: { edge: Edge; box: () => HTMLElement | null | undefined; set: (w: number) => void; done: () => void; dragging?: (on: boolean) => void }): Resizer {
  return {
    drag(e, handle) {
      const box = o.box();
      if (e.button !== 0 || !box) return;
      e.preventDefault();
      const h = handle ?? (e.currentTarget as HTMLElement);
      h.setPointerCapture(e.pointerId);
      o.dragging?.(true);
      const r = box.getBoundingClientRect();
      // keep the grabbed point under the pointer
      const width = o.edge === 'right' ? (x: number) => r.right - (x - (e.clientX - r.left)) : (x: number) => x + (r.right - e.clientX) - r.left;
      const end = new AbortController();
      const up = () => { end.abort(); o.dragging?.(false); o.done(); };
      h.addEventListener('pointermove', (ev) => o.set(width(ev.clientX)), { signal: end.signal });
      h.addEventListener('pointerup', up, { signal: end.signal });
      h.addEventListener('pointercancel', up, { signal: end.signal });
    },
    key(e) {
      const box = o.box();
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !box) return;
      e.preventDefault();
      const wider = e.key === (o.edge === 'right' ? 'ArrowLeft' : 'ArrowRight');
      o.set(box.offsetWidth + (wider ? 1 : -1) * (e.shiftKey ? 80 : 24));
      o.done();
    },
  };
}
