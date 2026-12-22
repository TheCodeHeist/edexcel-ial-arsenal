/* Tooltip: the name or a short hint for a control, shown beside it (design-system/ui/tooltip.md).

   The browser's own title tooltips never show on a touch screen, can't be reached from the keyboard, and look like
   nothing else on the site. This takes them over, for the whole site at once: any element with a title (or
   data-tip) gets the site's tooltip instead. Code keeps writing title="Clear the pad" as before, and nothing has to
   be moved onto a component, so no page can miss it.

   - Mouse: it shows after a short wait over the element (quickly when moving from one tooltip to the next), stays
     while the pointer moves onto it, and goes when the pointer leaves.
   - Keyboard: it shows while the element has keyboard focus.
   - Touch: a long press shows it, and the tap that ends the long press doesn't also press the button.
   - Escape, scrolling or a press anywhere hides it. It never takes focus.
   - It lives in the browser's top layer (the popover API), so it shows over dialogs, bars and sheets, needs no
     z-index, and is never cut off by a scrolling panel. It sits above the element, or below when there's no room.

   Screen readers already get the title (as the name or description), so the bubble itself is hidden from them. While
   the mouse is over an element its title is parked in data-tip, so the browser's own tooltip doesn't show as well;
   it is put back when the mouse leaves. An element with data-no-tip keeps the browser's behaviour. */

const SHOW_AFTER = 450;      // ms over an element before it shows
const WARM_FOR = 400;        // ms after one hides during which the next shows at once
const LONG_PRESS = 450;      // ms a finger has to stay down
const GAP = 8, EDGE = 8;

let bubble: HTMLDivElement | null = null;
let current: Element | null = null;
let showTimer: ReturnType<typeof setTimeout> | undefined;
let hideTimer: ReturnType<typeof setTimeout> | undefined;
let warmUntil = 0;
let started = false;

/** The text an element's tooltip shows, or '' for none. */
function textOf(el: Element): string {
  return (el.getAttribute('title') || el.getAttribute('data-tip') || '').trim();
}

/** The nearest element (from the event target up) that has a tooltip of its own. */
function tipTarget(t: EventTarget | null): Element | null {
  const el = (t as Element | null)?.closest?.('[title],[data-tip]');
  if (!el || el.closest('[data-no-tip]') || el === bubble) return null;
  // a title on these isn't a tooltip: a frame's title names it, <link>/<style> titles name stylesheets
  if (/^(IFRAME|LINK|STYLE|HTML|BODY)$/.test(el.tagName)) return null;
  return textOf(el) ? el : null;
}

function ensureBubble(): HTMLDivElement {
  if (bubble?.isConnected) return bubble;
  const b = document.createElement('div');
  b.className = 'ui-tooltip';
  b.setAttribute('role', 'tooltip');
  b.setAttribute('aria-hidden', 'true');
  b.popover = 'manual';
  b.addEventListener('pointerenter', () => clearTimeout(hideTimer));
  b.addEventListener('pointerleave', () => hideSoon());
  // outside <body>, which the soft navigation swaps
  document.documentElement.append(b);
  bubble = b;
  return b;
}

/* Parks the title in data-tip while the mouse is over it, so the browser's own tooltip stays away. */
function park(el: Element) {
  const t = el.getAttribute('title');
  if (t == null) return;
  el.setAttribute('data-tip', t);
  el.setAttribute('data-tip-parked', '');
  el.removeAttribute('title');
}
function unpark(el: Element) {
  if (!el.hasAttribute('data-tip-parked')) return;
  el.removeAttribute('data-tip-parked');
  // if the page set a new title meanwhile, that one wins
  if (!el.hasAttribute('title')) el.setAttribute('title', el.getAttribute('data-tip') ?? '');
  el.removeAttribute('data-tip');
}

function place(b: HTMLElement, el: Element) {
  const r = el.getBoundingClientRect();
  const W = document.documentElement.clientWidth, H = innerHeight;
  const w = b.offsetWidth, h = b.offsetHeight;
  let top = r.top - GAP - h, side = 'top';
  if (top < EDGE && r.bottom + GAP + h <= H - EDGE) { top = r.bottom + GAP; side = 'bottom'; }
  const left = Math.min(Math.max(r.left + r.width / 2 - w / 2, EDGE), Math.max(EDGE, W - EDGE - w));
  b.style.left = `${Math.round(left)}px`;
  b.style.top = `${Math.round(Math.max(EDGE, top))}px`;
  b.dataset.side = side;
}

function show(el: Element) {
  clearTimeout(showTimer); clearTimeout(hideTimer);
  const text = textOf(el);
  if (!text || !el.isConnected) return;
  const b = ensureBubble();
  current = el;
  b.textContent = text;
  try { if (b.matches(':popover-open')) b.hidePopover(); b.showPopover(); } catch { return; }
  place(b, el);
  b.dataset.open = '';
}

function hide() {
  clearTimeout(showTimer); clearTimeout(hideTimer);
  if (current) { unpark(current); current = null; }
  if (!bubble?.hasAttribute('data-open')) return;
  delete bubble.dataset.open;
  warmUntil = Date.now() + WARM_FOR;
  try { bubble.hidePopover(); } catch { /* already gone */ }
}
// a short grace, so the pointer can cross the gap onto the bubble (it must be hoverable, WCAG 1.4.13)
function hideSoon() { clearTimeout(hideTimer); hideTimer = setTimeout(hide, 120); }

/* ---------- mouse ---------- */
function over(e: PointerEvent) {
  if (e.pointerType === 'touch') return;
  const el = tipTarget(e.target);
  if (el === current) { clearTimeout(hideTimer); return; }
  if (!el) { if (current && !bubble?.contains(e.target as Node)) hideSoon(); return; }
  if (current) unpark(current);
  park(el);
  current = el;
  clearTimeout(showTimer); clearTimeout(hideTimer);
  const wait = Date.now() < warmUntil || bubble?.hasAttribute('data-open') ? 0 : SHOW_AFTER;
  showTimer = setTimeout(() => show(el), wait);
}
function out(e: PointerEvent) {
  if (e.pointerType === 'touch' || !current) return;
  const to = e.relatedTarget as Node | null;
  if (to && (current.contains(to) || bubble?.contains(to))) return;
  hideSoon();
}

/* ---------- keyboard ---------- */
function focusIn(e: FocusEvent) {
  const el = e.target as Element;
  if (!el.matches?.(':focus-visible')) return;
  const t = tipTarget(el);
  // only the focused element's own tooltip: a tooltip on a parent card isn't about this control
  if (t === el) { current = el; show(el); }
}
function focusOut(e: FocusEvent) {
  if (current && e.target === current) hide();
}

/* ---------- touch: long press ---------- */
let press: { el: Element; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
let shownByPress: Element | null = null;
function down(e: PointerEvent) {
  if (bubble?.hasAttribute('data-open') && !bubble.contains(e.target as Node)) hide();
  if (e.pointerType !== 'touch') return;
  const el = tipTarget(e.target);
  if (!el) return;
  const p = { el, x: e.clientX, y: e.clientY, timer: setTimeout(() => {
    press = null;
    shownByPress = el;
    show(el);
    // hides by itself after a while, since there's no "pointer left" on a touch screen
    clearTimeout(hideTimer); hideTimer = setTimeout(hide, 2600);
  }, LONG_PRESS) };
  press = p;
}
function move(e: PointerEvent) {
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) { clearTimeout(press.timer); press = null; }
}
function up() {
  if (press) { clearTimeout(press.timer); press = null; }
}
// the tap that ends a long press only showed the tooltip: it doesn't press the button or follow the link
function click(e: MouseEvent) {
  if (!shownByPress) return;
  if (shownByPress.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); }
  shownByPress = null;
}
function menu(e: Event) {
  // Android opens a context menu on a long press: not on something whose tooltip just showed
  if (shownByPress && shownByPress.contains(e.target as Node)) e.preventDefault();
}

function key(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !bubble?.hasAttribute('data-open')) return;
  // the first Escape only hides the tooltip; the next one reaches the dialog or popover behind
  e.preventDefault(); e.stopPropagation();
  hide();
}

/** Starts the site's tooltips. The layouts call it once per page load; calling it again does nothing. */
export function initTooltips() {
  if (started || typeof document === 'undefined') return;
  started = true;
  const d = document;
  d.addEventListener('pointerover', over, true);
  d.addEventListener('pointerout', out, true);
  d.addEventListener('pointerdown', down, true);
  d.addEventListener('pointermove', move, true);
  d.addEventListener('pointerup', up, true);
  d.addEventListener('pointercancel', up, true);
  d.addEventListener('click', click, true);
  d.addEventListener('contextmenu', menu, true);
  d.addEventListener('focusin', focusIn);
  d.addEventListener('focusout', focusOut);
  d.addEventListener('keydown', key, true);
  addEventListener('scroll', hide, { capture: true, passive: true });
  addEventListener('blur', hide);
  // a soft page swap takes the element away: the bubble mustn't stay behind
  d.addEventListener('astro:after-swap', hide);
}

