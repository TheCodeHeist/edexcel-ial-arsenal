/* How a bottom sheet moves: every Drawer, and every Dialog on a phone (design-system/ui/drawer.md). One engine,
   so all of them feel the same.

   - Snap points: the heights the sheet rests at, as a share of the screen (0.4) or in pixels ('320px'), lowest
     first. With none, the sheet rests at its content's height.
   - Drag it by the notch or the header. Let go and it goes where the drag was heading, not only where the finger
     stopped: a flick moves it on a snap point, or closes it. Past 30% of the way down from the lowest point, it
     closes.
   - Pulled above its highest point it gives a little and springs back (rubber band). It opens with a soft spring
     and slides away fast when closed. The backdrop fades with it, and the notch lights up while it's held.
   - Under reduced motion it moves without animating.

   The sheet hangs UNDER (48px, --ui-sheet-under in dialog.css) below the screen's edge, out of sight, so the
   spring and the rubber band never show a gap under it. */

export type SnapPoint = number | `${number}px`;

export interface SheetConfig {
  snapPoints?: readonly SnapPoint[];
  /** which snap point it rests at, as an index into snapPoints */
  snap: number;
  onSnap: (index: number) => void;
  /** false: it can't be swiped or tapped away, only closed by its own buttons */
  dismissible: boolean;
  /** how far down from the lowest snap point (0 to 1) a drag has to go to close it */
  closeThreshold: number;
  onDismiss: () => void;
}

const reduced = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const OPEN_EASE = 'cubic-bezier(.32,1.28,.5,1)';   // a small overshoot: the sheet lands, it doesn't stop dead
const SETTLE_EASE = 'cubic-bezier(.2,.85,.25,1)';  // --sheet-ease
const AWAY_EASE = 'cubic-bezier(.4,0,.8,.4)';
const rubber = (over: number) => 36 * (1 - Math.exp(-over / 90));

export class SheetMotion {
  private y = 0;                 // the sheet's current translateY in px (0 = fully up)
  private offsets: number[] = [0];
  private under = 0;
  private drag: { id: number; startY: number; from: number; moving: boolean; samples: [number, number][] } | null = null;
  private dragged = false;
  private anim: Animation | null = null;
  private readonly off: (() => void)[] = [];

  constructor(private dlg: HTMLDialogElement, private box: HTMLElement, private cfg: () => SheetConfig) {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K | string, f: (e: never) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(k, f as EventListener, o);
      this.off.push(() => t.removeEventListener(k, f as EventListener, o));
    };
    on(box, 'pointerdown', (e: PointerEvent) => this.down(e));
    on(window, 'pointermove', (e: PointerEvent) => this.move(e));
    on(window, 'pointerup', (e: PointerEvent) => this.up(e));
    on(window, 'pointercancel', (e: PointerEvent) => this.up(e));
    on(window, 'resize', () => { this.measure(); this.set(this.offsets[this.index()] ?? 0); });
    // a tap that ended a drag on the notch must not also count as a tap on it
    on(box, 'click', (e: MouseEvent) => { if (this.dragged) { e.stopPropagation(); e.preventDefault(); this.dragged = false; } }, { capture: true });
  }

  private index() {
    const n = this.offsets.length;
    return Math.min(Math.max(this.cfg().snap, 0), n - 1);
  }

  /** Works out the resting positions from the snap points, the screen and the sheet's own height. */
  measure() {
    const { snapPoints } = this.cfg();
    this.under = parseFloat(getComputedStyle(this.box).getPropertyValue('--ui-sheet-under')) || 0;
    const vh = window.visualViewport?.height ?? innerHeight;
    if (snapPoints?.length) {
      const px = snapPoints.map((p) => (typeof p === 'number' ? p * vh : parseFloat(p)));
      const top = Math.min(Math.max(...px), vh * 0.96);
      this.box.style.setProperty('--ui-sheet-h', `${Math.round(top)}px`);
      const visible = this.box.offsetHeight - this.under;
      this.offsets = px.map((h) => Math.max(0, visible - Math.min(h, visible)));
    } else {
      this.box.style.removeProperty('--ui-sheet-h');
      this.offsets = [0];
    }
  }

  private get closed() { return this.box.offsetHeight; }

  private set(y: number) {
    this.y = y;
    this.box.style.transform = `translateY(${y}px)`;
    // the backdrop is fully there at the lowest snap point or higher, and fades out below it
    const low = this.offsets[0], range = this.closed - low;
    const o = y <= low ? 1 : Math.max(0, 1 - (y - low) / (range || 1));
    this.dlg.style.setProperty('--ui-scrim-o', o.toFixed(3));
  }

  private animateTo(y: number, ms: number, easing: string): Promise<void> {
    this.anim?.cancel();
    const from = this.y;
    this.set(y);
    if (reduced() || ms === 0 || Math.abs(from - y) < 1) return Promise.resolve();
    this.anim = this.box.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${y}px)` }], { duration: ms, easing });
    return this.anim.finished.then(() => undefined, () => undefined);
  }

  /** Slides the sheet up from below the screen to its snap point. */
  enter() {
    this.measure();
    this.set(this.closed);
    this.dlg.style.setProperty('--ui-scrim-o', '0');
    requestAnimationFrame(() => {
      this.dlg.style.removeProperty('--ui-scrim-o');
      void this.animateTo(this.offsets[this.index()], 420, OPEN_EASE);
    });
  }

  /** Slides the sheet away; the promise ends when it's out of sight. */
  exit(): Promise<void> {
    return this.animateTo(this.closed, 220, AWAY_EASE);
  }

  /** Moves to a snap point (the notch's tap and arrow keys use this). */
  goTo(i: number) {
    const n = this.offsets.length, to = Math.min(Math.max(i, 0), n - 1);
    if (to !== this.index()) { this.cfg().onSnap(to); buzz(); }
    void this.animateTo(this.offsets[to], 320, SETTLE_EASE);
  }

  /** The snap point after this one, wrapping round to the first: what a tap on the notch does. */
  cycle() {
    if (this.offsets.length > 1) this.goTo((this.index() + 1) % this.offsets.length);
  }

  get snapCount() { return this.offsets.length; }

  private down(e: PointerEvent) {
    if (e.button > 0) return;
    const t = e.target as Element;
    if (!t.closest('[data-drag-handle]') || t.closest('button:not(.ui-notch),a,input,select,textarea,[contenteditable],[data-no-drag]')) return;
    this.anim?.cancel();
    this.set(this.y);
    this.drag = { id: e.pointerId, startY: e.clientY, from: this.y, moving: false, samples: [[e.timeStamp, e.clientY]] };
  }

  private move(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const dy = e.clientY - d.startY;
    if (!d.moving && Math.abs(dy) > 4) { d.moving = true; this.box.dataset.dragging = ''; this.dlg.dataset.dragging = ''; }
    if (!d.moving) return;
    d.samples.push([e.timeStamp, e.clientY]);
    if (d.samples.length > 6) d.samples.shift();
    let y = d.from + dy;
    const top = this.offsets[this.offsets.length - 1];
    if (y < top) y = top - rubber(top - y);
    if (!this.cfg().dismissible && y > this.offsets[0]) y = this.offsets[0] + rubber(y - this.offsets[0]);
    this.set(y);
  }

  private up(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    delete this.box.dataset.dragging;
    delete this.dlg.dataset.dragging;
    if (!d.moving) return;
    this.dragged = true;
    setTimeout(() => { this.dragged = false; }, 0);

    // speed over the last few moves, in px per ms (down is positive)
    const [t0, y0] = d.samples[0], [t1, y1] = d.samples[d.samples.length - 1];
    const v = t1 > t0 ? (y1 - y0) / (t1 - t0) : 0;
    const aim = this.y + v * 180;
    const { dismissible, closeThreshold } = this.cfg();
    const low = this.offsets[0];

    if (dismissible && (aim > low + (this.closed - low) * closeThreshold || (v > 0.9 && this.y > low))) {
      void this.exit().then(() => this.cfg().onDismiss());
      return;
    }
    let best = 0;
    this.offsets.forEach((o, i) => { if (Math.abs(o - aim) < Math.abs(this.offsets[best] - aim)) best = i; });
    // a clear flick always moves at least one snap point in its direction
    const cur = this.index();
    if (best === cur && Math.abs(v) > 0.4) best = Math.min(Math.max(cur + (v < 0 ? 1 : -1), 0), this.offsets.length - 1);
    this.goTo(best);
  }

  destroy() {
    this.anim?.cancel();
    this.off.forEach((f) => f());
    this.box.style.removeProperty('transform');
    this.box.style.removeProperty('--ui-sheet-h');
    this.dlg.style.removeProperty('--ui-scrim-o');
  }
}

/** A tiny tick on phones that can (Android); others ignore it. */
function buzz() {
  try { navigator.vibrate?.(6); } catch { /* not allowed here */ }
}
