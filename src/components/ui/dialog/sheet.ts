/* How a bottom sheet moves: every Drawer, every Dialog on a phone, and the labs' docked phone panels
   (SimWorkspace). One engine, so all of them feel the same (design-system/ui/drawer.md).

   - Snap points: the heights the sheet rests at, as a share of the screen (0.4) or in pixels ('320px'), lowest
     first. With none, the sheet rests at its content's height.
   - Drag it by the notch or the header (anything marked data-drag-handle). Let go and it goes where the drag was
     heading, not only where the finger stopped: a flick moves it on a snap point, or closes it. Past 30% of the
     way down from the lowest point, it closes.
   - Pulled above its highest point it gives a little and springs back (rubber band). It opens with a soft spring
     and slides away fast when closed. The notch lights up while it's held.
   - While a text field inside it has focus (so a phone keyboard is up), it goes all the way up; when the field
     loses focus it goes back to the height it was at. If the student moves it in between, that height stays.
   - Under reduced motion it moves without animating.

   The engine only works in one number, y: how far below its highest point the sheet is (0 = fully up). A
   SheetSurface turns y into something on screen. A Dialog's sheet slides (a transform, and the backdrop fades with
   it); a persistent lab sheet morphs back into its dock. */

export type SnapPoint = number | `${number}px`;

/** Every sheet rests at these unless it is given its own: half the screen and nearly all of it. The content never
   decides the height, so even a one-line sheet can be pulled up or down the same way. */
export const SHEET_SNAPS: readonly SnapPoint[] = [0.5, 0.94];

/** Where a modal sheet with the usual snap points opens. On a phone it opens all the way up, so everything in it is
   in reach of the thumb straight away (owner, 2026-12-23); on a tablet or wider it opens half-way. A sheet with its
   own snap points opens where its owner says. The lab panels that stay docked under the stage (drawer/Persistent)
   are not modal and keep opening half-way, so the stage stays in view. */
export function openingSnap(points: readonly SnapPoint[], fallback = 0): number {
  if (points !== SHEET_SNAPS) return fallback;
  return document.documentElement.dataset.surface === 'phone' ? points.length - 1 : 0;
}

export interface SheetConfig {
  snapPoints?: readonly SnapPoint[];
  /** which snap point it rests at, as an index into snapPoints */
  snap: number;
  modalMotion?: 'calm';
  /** The owner releases interaction promptly and continues the visual exit. */
  releaseOnDismiss?: boolean;
  onSnap: (index: number, reason: 'user' | 'keyboard') => void;
  /** false: it can't be swiped or tapped away, only closed by its own buttons */
  dismissible: boolean;
  /** how far down from the lowest snap point (0 to 1) a drag has to go to close it */
  closeThreshold: number;
  onDismiss: () => void;
}

export interface SheetSurface {
  /** Header drags start on [data-drag-handle] inside this element. */
  root: HTMLElement;
  /** Actual scrollport for phone content-edge gestures; not any nested scroller. */
  edgeScroll?(target: Element): HTMLElement | null;
  /** Extra safe space above the highest snap, at most a few pixels. */
  topTravel?(): number;
  /** Optional for surfaces that remain mounted in their closed pose. */
  presented?(): boolean;
  /** This surface stays visible as a dock pill instead of sliding away. */
  returnsToDock?: boolean;
  /** Real-layout morph: animate hit geometry directly at each frame, using the original calm snap timing. */
  realMorph?: boolean;
  /** Physical full-height track for original real-layout gestures. */
  realTrackHeight?(): number;
  /** the resting positions (y for each snap point, lowest first) and the y at which it is out of sight */
  measure(snapPx: number[] | null): { offsets: number[]; closed: number };
  /** puts the sheet at y now */
  place(y: number): void;
  /** Prepare the moving geometry once rather than laying it out at every drag position. */
  prepare?(): void;
  /** Read a surface's visible position only when an animation is about to be interrupted. */
  readY?(): number;
  /** the element to animate and the keyframe that puts it at y */
  target: Element;
  frame(y: number): Keyframe;
  /** Preserve the actually painted shape when reversing or retargeting motion. */
  readFrame?(): Keyframe;
  /** Optional second visual track driven by the same engine and easing. */
  animateCompanion?(from: number, to: number, options: KeyframeAnimationOptions): Animation;
  /** marks the drag (the notch lights up, transitions pause) */
  held(on: boolean): void;
  /** called when the sheet comes to rest somewhere new (after an animation, or straight away under reduced motion) */
  settled?(y: number): void;
  destroy?(): void;
}

/** Real drawer callers use the original, non-overshooting motion only on phones. */
export function calmPhoneDrawers(): boolean {
  return document.documentElement.dataset.surface === 'phone';
}

const reduced = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const OPEN_EASE = 'cubic-bezier(.32,1.28,.5,1)';   // a small overshoot: the sheet lands, it doesn't stop dead
const SETTLE_EASE = 'cubic-bezier(.2,.85,.25,1)';  // --sheet-ease
const AWAY_EASE = 'cubic-bezier(.4,0,.8,.4)';
const CALM_EASE = 'cubic-bezier(.2,.8,.23,1)';
const CALM_MS = 360;
const rubber = (over: number) => 36 * (1 - Math.exp(-over / 90));
// the layout viewport: unlike visualViewport it doesn't shrink when a phone keyboard opens, so the sheet keeps its size
const screenH = () => document.documentElement.clientHeight || innerHeight;
// inputs that don't bring up a keyboard
const NO_KEYS = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);

/** Snap points in pixels, or null when there are none. */
export function snapPixels(points: readonly SnapPoint[] | undefined): number[] | null {
  if (!points?.length) return null;
  const vh = screenH();
  return points.map((p) => (typeof p === 'number' ? p * vh : parseFloat(p)));
}

/**
 * A bounded sheet can use its own measured content height as its lower stop.
 * The full stop stays available; if the content is too tall, retain the normal
 * stops and open at the full one so the body can scroll.
 */
export function contentOpeningPlan(points: readonly SnapPoint[], box: HTMLElement): {
  points: readonly SnapPoint[]; snap: number;
} {
  const oldHeight = box.style.height;
  box.style.height = 'auto';
  const under = parseFloat(getComputedStyle(box).getPropertyValue('--ui-sheet-under')) || 0;
  const content = Math.ceil(box.getBoundingClientRect().height - under);
  box.style.height = oldHeight;
  const highest = points.at(-1);
  const available = snapPixels(points)?.at(-1);
  if (highest === undefined || available === undefined || content <= 0 || content >= Math.round(available)) {
    return { points, snap: Math.max(0, points.length - 1) };
  }
  return { points: [`${content}px`, highest], snap: 0 };
}

/** The surface of a Dialog's or Drawer's sheet: it slides, and the backdrop fades out below the lowest snap point. */
export function dialogSurface(dlg: HTMLElement, box: HTMLElement, syncScrim = false): SheetSurface {
  let low = 0, closed = 0, topTravel = 0;
  const opacity = (y: number) => y <= low ? 1 : Math.max(0, 1 - (y - low) / ((closed - low) || 1));
  return {
    root: box,
    target: box,
    edgeScroll(target) {
      return target.closest<HTMLElement>('[data-sheet-scroll],.ui-dialog-body')
        ?? (box.matches('.ui-popover[data-sheet]') ? box : null);
    },
    topTravel: () => topTravel,
    measure(px) {
      const under = parseFloat(getComputedStyle(box).getPropertyValue('--ui-sheet-under')) || 0;
      let offsets = [0];
      if (px) {
        const top = Math.min(Math.max(...px), screenH() * 0.96);
        box.style.setProperty('--ui-sheet-h', `${Math.round(top)}px`);
        const visible = box.offsetHeight - under;
        offsets = px.map((h) => Math.max(0, visible - Math.min(h, visible)));
      } else {
        box.style.removeProperty('--ui-sheet-h');
      }
      low = offsets[0];
      closed = box.offsetHeight;
      const safeTop = parseFloat(getComputedStyle(box).getPropertyValue('--sheet-safe-top')) || 0;
      topTravel = Math.min(8, Math.max(0, screenH() - (closed - under) - safeTop));
      return { offsets, closed };
    },
    place(y) {
      box.style.transform = `translateY(${y}px)`;
      dlg.style.setProperty('--ui-scrim-o', opacity(y).toFixed(3));
    },
    frame: (y) => ({ transform: `translateY(${y}px)` }),
    ...(syncScrim ? {
      animateCompanion: (from: number, to: number, options: KeyframeAnimationOptions) => {
        const frames: Keyframe[] = [{ '--ui-scrim-o': String(opacity(from)), offset: 0 }];
        const crossing = (low - from) / (to - from);
        if (crossing > 0 && crossing < 1) frames.push({ '--ui-scrim-o': '1', offset: crossing });
        frames.push({ '--ui-scrim-o': String(opacity(to)), offset: 1 });
        return dlg.animate(frames, options);
      },
      readY: () => {
        const transform = getComputedStyle(box).transform;
        return transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42;
      },
    } : {}),
    held(on) {
      for (const n of [box, dlg]) { if (on) n.dataset.dragging = ''; else delete n.dataset.dragging; }
    },
    destroy() {
      box.style.removeProperty('transform');
      box.style.removeProperty('--ui-sheet-h');
      dlg.style.removeProperty('--ui-scrim-o');
    },
  };
}

export class SheetMotion {
  private y = 0;
  private offsets: number[] = [0];
  private closedAt = 0;
  private drag: { id: number; source: 'pointer' | 'edge'; startY: number; from: number; moving: boolean; samples: [number, number][] } | null = null;
  private edge: { id: number; scroll: HTMLElement; x: number; y: number; top: boolean; bottom: boolean; claimed: boolean } | null = null;
  private dragged = false;
  private anim: Animation | null = null;
  private companion: Animation | null = null;
  private readonly off: (() => void)[] = [];
  private typing: { back: number } | null = null;   // raised for a text field; where to go back to
  private auto = false;                             // the engine, not the student, is moving it
  private gone = false;
  private refitDue = false;                         // the space changed while a finger held the sheet

  private on(t: EventTarget, k: string, f: (e: never) => void, o?: AddEventListenerOptions) {
    t.addEventListener(k, f as EventListener, o);
    this.off.push(() => t.removeEventListener(k, f as EventListener, o?.capture ?? false));
  }

  constructor(private s: SheetSurface, private cfg: () => SheetConfig) {
    const on = this.on.bind(this);
    on(s.root, 'pointerdown', (e: PointerEvent) => this.down(e));
    on(window, 'pointermove', (e: PointerEvent) => this.move(e));
    on(window, 'pointerup', (e: PointerEvent) => this.up(e));
    on(window, 'pointercancel', (e: PointerEvent) => this.up(e));
    if (s.edgeScroll) {
      // Observe the first touch movement before native scrolling commits. Once
      // the browser has chosen scrolling, never take it over mid-gesture.
      on(window, 'touchstart', (e: TouchEvent) => {
        if (this.edge && e.touches.length !== 1) this.cancelEdge();
      }, { capture: true, passive: true });
      on(s.root, 'touchstart', (e: TouchEvent) => this.edgeStart(e), { capture: true, passive: true });
      on(s.root, 'touchmove', (e: TouchEvent) => this.edgeMove(e), { capture: true, passive: false });
      on(window, 'touchend', (e: TouchEvent) => this.edgeEnd(e), { capture: true, passive: true });
      on(window, 'touchcancel', (e: TouchEvent) => this.edgeEnd(e, true), { capture: true, passive: true });
    }
    on(window, 'resize', () => {
      if (this.drag) return;
      if (this.s.prepare) this.cancelAnimation();
      this.measure();
      this.set(this.s.presented?.() === false ? this.closedAt : (this.offsets[this.index()] ?? 0));
      if (this.s.prepare) this.s.settled?.(this.y);
    });
    // a tap that ended a drag on the notch must not also count as a tap on it
    on(s.root, 'click', (e: MouseEvent) => { if (this.dragged) { e.stopPropagation(); e.preventDefault(); this.dragged = false; } }, { capture: true });
  }

  private index() {
    return Math.min(Math.max(this.cfg().snap, 0), this.offsets.length - 1);
  }

  /** Works out the resting positions again (the snap points, the screen or the content changed). */
  measure() {
    const m = this.s.measure(snapPixels(this.cfg().snapPoints));
    this.offsets = m.offsets;
    this.closedAt = m.closed;
  }

  private set(y: number) {
    this.y = y;
    this.s.place(y);
  }

  /** The space the sheet has to fit in changed (a phone keyboard opened or closed): work out its stops again and
     rest at the same one. A sheet being held waits until the finger lets go. */
  refit(): Promise<void> {
    if (this.gone || this.s.presented?.() === false) return Promise.resolve();
    if (this.drag) { this.refitDue = true; return Promise.resolve(); }
    this.refitDue = false;
    this.measure();
    return this.animateTo(this.offsets[this.index()] ?? 0, this.s.realMorph ? CALM_MS : 320,
      this.s.realMorph ? CALM_EASE : SETTLE_EASE);
  }

  /** After a drag: take in a change of space that came during it, keeping the height the finger left. */
  private refitAfterDrag() {
    if (!this.refitDue) return;
    this.refitDue = false;
    const height = this.closedAt - this.y;
    this.measure();
    this.y = this.closedAt - height;
  }

  private animateTo(y: number, ms: number, easing: string): Promise<void> {
    const from = this.currentY();
    const paintedStart = (this.s.realMorph || this.anim?.playState === 'running') ? this.s.readFrame?.() : undefined;
    this.cancelAnimation();
    if (reduced() || ms === 0 || Math.abs(from - y) < 1) {
      this.set(y);
      this.s.settled?.(y);
      return Promise.resolve();
    }
    this.s.prepare?.();
    this.set(y);
    const options = { duration: ms, easing };
    this.anim = this.s.target.animate([paintedStart ?? this.s.frame(from), this.s.frame(y)], options);
    this.companion = this.s.animateCompanion?.(from, y, options) ?? null;
    return this.anim.finished.then(() => { this.s.settled?.(y); }, () => undefined);
  }

  private cancelAnimation() {
    this.anim?.cancel();
    this.companion?.cancel();
    this.anim = this.companion = null;
  }

  private currentY() {
    return this.anim?.playState === 'running' ? (this.s.readY?.() ?? this.y) : this.y;
  }

  /** A modal springs up; a persistent panel grows straight out of its pill. */
  enter() {
    this.measure();
    const show = () => {
      const to = this.offsets[this.index()];
      return this.s.returnsToDock || this.cfg().modalMotion === 'calm'
        ? this.animateTo(to, CALM_MS, CALM_EASE)
        : this.animateTo(to, 420, OPEN_EASE);
    };
    // Don't collapse a still-clipped plane to pill size for a frame on reversal.
    if (this.s.returnsToDock && this.anim?.playState === 'running') {
      void show();
      return;
    }
    this.set(this.closedAt);
    if (this.s.prepare) this.s.settled?.(this.y);
    // The real-layout morph is ready in the same transaction; don't impose an extra frame on pointer release.
    if (this.s.realMorph) void show();
    else requestAnimationFrame(() => { if (!this.gone && this.s.presented?.() !== false) void show(); });
  }

  /** Measure and place a persistent surface closed without starting an animation. */
  park() {
    this.edge = null;
    if (this.drag?.source === 'edge') { this.drag = null; this.s.held(false); }
    this.measure(); this.set(this.closedAt); if (this.s.prepare) this.s.settled?.(this.y);
  }

  /** A modal slides away; a persistent sheet eases back into its visible launcher. */
  exit(): Promise<void> {
    this.edge = null;
    if (this.drag?.source === 'edge') { this.drag = null; this.s.held(false); }
    return this.s.returnsToDock || this.cfg().modalMotion === 'calm'
      ? this.animateTo(this.closedAt, CALM_MS, CALM_EASE)
      : this.animateTo(this.closedAt, 220, AWAY_EASE);
  }

  /** Moves to a snap point (the notch's tap and arrow keys use this). */
  goTo(i: number) {
    if (this.gone) return;
    if (!this.auto) this.typing = null;   // the student chose a height: keep it after typing too
    const n = this.offsets.length, to = Math.min(Math.max(i, 0), n - 1);
    if (to !== this.index()) { this.cfg().onSnap(to, this.auto ? 'keyboard' : 'user'); if (!this.auto) buzz(); }
    void this.animateTo(this.offsets[to], this.s.realMorph ? CALM_MS : 320, this.s.realMorph ? CALM_EASE : SETTLE_EASE);
  }

  private autoGo(i: number) {
    this.auto = true;
    this.goTo(i);
    this.auto = false;
  }

  /** Raises the sheet all the way while a text field for which inside() is true has focus, and lowers it back
     afterwards (unless the student moved it meanwhile). */
  expandWhileTyping(inside: (el: Element) => boolean) {
    const typed = (el: EventTarget | null): boolean => el instanceof HTMLElement && inside(el) &&
      (el.matches('textarea,math-field,[contenteditable]:not([contenteditable="false"])') ||
        (el instanceof HTMLInputElement && !NO_KEYS.has(el.type)));
    this.on(document, 'focusin', (e: FocusEvent) => {
      if (!typed(e.target) || this.typing) return;
      const top = this.offsets.length - 1, at = this.index();
      if (at === top) return;
      this.typing = { back: at };
      this.autoGo(top);
    });
    this.on(document, 'focusout', () => {
      // focus moves in two steps (out, then in); look once it has landed
      setTimeout(() => {
        if (!this.typing || typed(document.activeElement)) return;
        const { back } = this.typing;
        this.typing = null;
        this.autoGo(back);
      }, 0);
    });
  }

  /** Persistent owners can dismiss or replace a pane without destroying its engine. */
  forgetTypingRestore() { this.typing = null; }

  /** The snap point after this one, wrapping round to the first: what a tap on the notch does. */
  cycle() {
    if (this.offsets.length > 1) this.goTo((this.index() + 1) % this.offsets.length);
  }

  /** Arrow Up/Down, Home and End on the notch move between snap points. */
  keys(e: KeyboardEvent) {
    const i = this.index(), n = this.offsets.length;
    const to = e.key === 'ArrowUp' ? i + 1 : e.key === 'ArrowDown' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (to === null) return;
    e.preventDefault();
    this.goTo(to);
  }

  private down(e: PointerEvent) {
    if (e.button > 0 || this.drag?.source === 'edge') return;
    const t = e.target as Element;
    if (!t.closest('[data-drag-handle]') || t.closest('button:not(.ui-notch),a,input,select,textarea,[contenteditable],[data-no-drag]')) return;
    this.edge = null;
    this.beginDrag(e.pointerId, e.clientY, e.timeStamp, 'pointer');
  }

  private beginDrag(id: number, y: number, time: number, source: 'pointer' | 'edge') {
    const position = this.currentY();
    this.cancelAnimation();
    this.set(position);
    this.drag = { id, source, startY: y, from: this.y, moving: false, samples: [[time, y]] };
  }

  /** Let content scroll normally in either direction. Only an already reached
   * edge can offer the outward pull to the same runner as the notch. */
  private edgeStart(e: TouchEvent) {
    if (this.edge?.claimed && e.touches.length !== 1) { this.cancelEdge(); return; }
    this.edge = null;
    if (!e.isTrusted || !calmPhoneDrawers() || e.touches.length !== 1 || this.drag ||
        this.s.presented?.() === false || this.s.root.closest('[inert]')) return;
    const target = e.composedPath().find((n): n is Element => n instanceof Element);
    if (!target || target.closest('input,select,textarea,label,math-field,[contenteditable],[data-no-drag],[data-drag-handle],[role="slider"],[role="application"],canvas,.car-track')) return;
    // A tap-only list row may start a pan, but an actual graphic or custom
    // drag surface retains its own gesture. An icon in a normal row is fine.
    if (target.closest('svg') && !target.closest('button,a,[role="button"]')) return;
    const scroll = this.s.edgeScroll?.(target);
    if (!scroll || !this.s.root.contains(scroll)) return;
    const modal = target.closest('dialog[open]'), owner = this.s.root.closest('dialog[open]');
    if (modal && modal !== owner) return;
    if (CSS.supports('selector(:popover-open)')) {
      const popup = target.closest(':popover-open');
      if (popup && popup !== this.s.root.closest(':popover-open')) return;
    }
    // A nested scroller, graph or custom touch gesture owns its own input,
    // even when it happens to sit at an edge of the outer sheet.
    for (let n: Element | null = target; n && n !== scroll; n = n.parentElement) {
      if (!(n instanceof HTMLElement)) continue;
      const style = getComputedStyle(n);
      const action = style.touchAction || '';
      if (action === 'none' || (action.includes('pan-x') && !action.includes('pan-y')) ||
          (/(auto|scroll)/.test(style.overflowY) && n.scrollHeight > n.clientHeight + 1) ||
          (/(auto|scroll)/.test(style.overflowX) && n.scrollWidth > n.clientWidth + 1)) return;
    }
    const top = scroll.scrollTop <= 1;
    const bottom = scroll.scrollTop >= scroll.scrollHeight - scroll.clientHeight - 1;
    if (!top && !bottom) return;
    const t = e.touches[0];
    this.edge = { id: t.identifier, scroll, x: t.clientX, y: t.clientY, top, bottom, claimed: false };
  }

  private edgeMove(e: TouchEvent) {
    const edge = this.edge;
    if (!edge) return;
    if (e.touches.length !== 1 || !edge.scroll.isConnected || this.s.presented?.() === false || this.s.root.closest('[inert]')) {
      this.cancelEdge(); return;
    }
    const t = e.touches[0];
    if (t.identifier !== edge.id) { this.cancelEdge(); return; }
    if (!edge.claimed) {
      const x = Math.abs(t.clientX - edge.x), dy = t.clientY - edge.y, y = Math.abs(dy);
      if (x > 4 && x >= y) { this.edge = null; return; }
      if (y < 4 || y < x * 1.2) return;
      const outward = dy > 0
        ? edge.top && edge.scroll.scrollTop <= 1
        : edge.bottom && edge.scroll.scrollTop >= edge.scroll.scrollHeight - edge.scroll.clientHeight - 1;
      if (!outward || !e.cancelable) { this.edge = null; return; }
      edge.claimed = true;
      // Browsers may hold several pixels of movement before the first
      // cancelable touchmove. Keep only the small recognition slop on the
      // first frame, then follow every subsequent physical increment.
      const anchor = t.clientY - Math.sign(dy) * 4;
      this.beginDrag(edge.id, anchor, e.timeStamp, 'edge');
    }
    if (!e.cancelable) { this.cancelEdge(); return; }
    e.preventDefault();
    this.moveDrag(edge.id, t.clientY, e.timeStamp, 'edge');
  }

  private edgeEnd(e: TouchEvent, cancelled = false) {
    const edge = this.edge;
    if (!edge || !Array.from(e.changedTouches).some(t => t.identifier === edge.id)) return;
    if (cancelled) { this.cancelEdge(); return; }
    this.edge = null;
    if (edge.claimed) this.finishDrag(edge.id, e.timeStamp, 'edge');
  }

  private cancelEdge() {
    this.edge = null;
    if (this.drag?.source !== 'edge') return;
    this.drag = null;
    this.s.held(false);
    this.refitAfterDrag();
    if (this.s.presented?.() !== false && !this.s.root.closest('[inert]')) {
      void this.animateTo(this.offsets[this.index()] ?? 0, this.s.realMorph ? CALM_MS : 320,
        this.s.realMorph ? CALM_EASE : SETTLE_EASE);
    }
  }

  private move(e: PointerEvent) { this.moveDrag(e.pointerId, e.clientY, e.timeStamp, 'pointer'); }

  private moveDrag(id: number, clientY: number, time: number, source: 'pointer' | 'edge') {
    const d = this.drag;
    if (!d || id !== d.id || source !== d.source) return;
    const dy = clientY - d.startY;
    if (!d.moving && (source === 'edge' ? Math.abs(dy) >= 4 : Math.abs(dy) > (this.s.realMorph ? 6 : 4))) {
      d.moving = true; this.s.prepare?.(); this.s.held(true);
    }
    if (!d.moving) return;
    d.samples.push([time, clientY]);
    if (d.samples.length > 6) d.samples.shift();
    let y = d.from + dy;
    const top = this.offsets[this.offsets.length - 1];
    if (source === 'edge' && y < top) {
      // A fully raised drawer offers a little resistance in its remaining
      // real safe space, rather than rubber-banding the scrolling contents.
      y = top - Math.min(this.s.topTravel?.() ?? 0, rubber(top - y));
    }
    if (source === 'edge' && !this.cfg().dismissible && y > this.offsets[0] && this.s.realMorph) {
      y = this.offsets[0] + rubber(y - this.offsets[0]);
    }
    if (this.s.realMorph) {
      // The original real surface clamps the normal handle's physical travel.
      const upper = source === 'edge' ? top - (this.s.topTravel?.() ?? 0) : top;
      return this.set(Math.max(upper, Math.min(this.s.realTrackHeight?.() ?? this.closedAt, y)));
    }
    if (source !== 'edge' && y < top) y = top - rubber(top - y);
    if (!this.cfg().dismissible && y > this.offsets[0]) y = this.offsets[0] + rubber(y - this.offsets[0]);
    this.set(Math.min(y, this.closedAt));
  }

  private up(e: PointerEvent) { this.finishDrag(e.pointerId, e.timeStamp, 'pointer'); }

  private finishDrag(id: number, time: number, source: 'pointer' | 'edge') {
    const d = this.drag;
    if (!d || id !== d.id || source !== d.source) return;
    this.drag = null;
    this.s.held(false);
    if (!d.moving) {
      if (this.refitDue) void this.refit();
      else if (this.s.prepare) this.s.settled?.(this.y);
      return;
    }
    this.refitAfterDrag();
    this.dragged = true;
    setTimeout(() => { this.dragged = false; }, 0);

    if (this.s.realMorph && this.offsets.length === 2) {
      // The original phone morph samples the last movement, not a long
      // momentum average. A pause before releasing means no velocity.
      const [t1, y1] = d.samples.at(-1)!;
      const [t0, y0] = d.samples.at(-2) ?? d.samples[0];
      const v = time - t1 < 70 && t1 > t0 ? Math.max(-1.5, Math.min(1.5, (y1 - y0) / (t1 - t0))) : 0;
      const low = this.offsets[0];
      const track = this.s.realTrackHeight?.() ?? this.closedAt;
      const aim = this.y + (Math.abs(this.y - d.from) > 18 ? v * 100 : 0);
      if (this.cfg().dismissible && aim > (low + track) / 2) this.cfg().onDismiss();
      else this.goTo(aim > low / 2 ? 0 : 1);
      return;
    }

    // speed over the last few moves, in px per ms (down is positive)
    const [t0, y0] = d.samples[0], [t1, y1] = d.samples[d.samples.length - 1];
    const v = t1 > t0 ? (y1 - y0) / (t1 - t0) : 0;
    const aim = this.y + v * 180;
    const { dismissible, closeThreshold } = this.cfg();
    const low = this.offsets[0];

    if (dismissible && (aim > low + (this.closedAt - low) * closeThreshold || (v > 0.9 && this.y > low))) {
      // Keep a persistent launcher responsive while its visual return runs.
      // Its owner starts the return when open changes, just as for Done.
      if (this.s.returnsToDock || this.cfg().releaseOnDismiss) this.cfg().onDismiss();
      else void this.exit().then(() => this.cfg().onDismiss());
      return;
    }
    let best = 0;
    this.offsets.forEach((o, i) => { if (Math.abs(o - aim) < Math.abs(this.offsets[best] - aim)) best = i; });
    // a clear flick always moves at least one snap point in its direction
    const cur = this.index();
    if (best === cur && Math.abs(v) > 0.4) best = Math.min(Math.max(cur + (v < 0 ? 1 : -1), 0), this.offsets.length - 1);
    this.goTo(best);
  }

  get snapCount() { return this.offsets.length; }

  destroy() {
    this.gone = true;
    this.edge = null;
    this.cancelAnimation();
    this.off.forEach((f) => f());
    this.s.held(false);
    this.s.destroy?.();
  }
}

/** A tiny tick on phones that can (Android); others ignore it. */
function buzz() {
  try { navigator.vibrate?.(6); } catch { /* not allowed here */ }
}
