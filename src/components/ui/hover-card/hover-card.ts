/* Hover Card: a preview of what a link points to, shown while a mouse rests on it or a keyboard focuses it
   (design-system/ui/hover-card.md). It is a look ahead for people who can hover, never the only way to reach
   something: the link still goes there, a tap on a touch screen just follows it, and screen readers get the link's
   own name (the card is hidden from them, as everything in it is on the page it links to).

   Any element with data-hover-card gets one. Its content comes from either
   - a <template data-hover-card-content> inside it (HoverCard.astro writes that), or
   - a renderer registered by name, for data-hover-card="<name>": registerHoverCard(name, (el) => node). Use this when
     many triggers on a page share one layout and a few data attributes can carry the rest (the repeat chips on a
     paper page: dozens per page, across thousands of pages, so a template each would weigh megabytes).
   Call initHoverCards() once from the page's script: it listens on the document, so it covers everything on the page
   and what a soft page swap brings in, and calling it twice does nothing.

   - shown after the pointer rests 500ms; once one is open, moving to the next trigger shows its card at once;
   - it stays while the pointer moves from the trigger onto the card, and goes 200ms after leaving both;
   - keyboard: shown when a trigger gets keyboard focus, gone on blur or Escape;
   - one card in the browser's top layer (the popover API), below the trigger or above it if there's no room. */

const OPEN_AFTER = 500;
const CLOSE_AFTER = 200;
const WARM_FOR = 400;
const GAP = 8;
const EDGE = 8;

let card: HTMLDivElement | null = null;
let current: HTMLElement | null = null;
let openTimer: ReturnType<typeof setTimeout> | undefined;
let closeTimer: ReturnType<typeof setTimeout> | undefined;
let warmUntil = 0;
let started = false;

const triggerOf = (t: EventTarget | null) =>
  (t instanceof Element ? t.closest<HTMLElement>('[data-hover-card]') : null);
const renderers = new Map<string, (el: HTMLElement) => Node | null>();
const hasContent = (el: HTMLElement) =>
  renderers.has(el.dataset.hoverCard ?? '') || !!el.querySelector(':scope > template[data-hover-card-content]');
function contentOf(el: HTMLElement): Node | null {
  const make = renderers.get(el.dataset.hoverCard ?? '');
  if (make) return make(el);
  return el.querySelector<HTMLTemplateElement>(':scope > template[data-hover-card-content]')?.content.cloneNode(true) ?? null;
}

/** Makes the content of every card whose trigger says data-hover-card="<name>". */
export function registerHoverCard(name: string, make: (el: HTMLElement) => Node | null) {
  renderers.set(name, make);
}

function ensureCard(): HTMLDivElement {
  if (card?.isConnected) return card;
  const c = document.createElement('div');
  c.className = 'ui-hover-card';
  c.popover = 'manual';
  c.setAttribute('aria-hidden', 'true');
  c.addEventListener('pointerenter', () => clearTimeout(closeTimer));
  c.addEventListener('pointerleave', (e) => { if (!current?.contains(e.relatedTarget as Node)) scheduleClose(); });
  // outside <body>, which the soft navigation swaps
  document.documentElement.append(c);
  card = c;
  return c;
}

function place(c: HTMLElement, el: HTMLElement) {
  const a = el.getBoundingClientRect();
  const w = c.offsetWidth, h = c.offsetHeight;
  const below = a.bottom + GAP + h <= innerHeight - EDGE || a.top - GAP - h < EDGE;
  const top = below ? a.bottom + GAP : a.top - GAP - h;
  const left = Math.min(Math.max(EDGE, a.left), innerWidth - w - EDGE);
  c.style.top = `${Math.round(top)}px`;
  c.style.left = `${Math.round(left)}px`;
  c.dataset.side = below ? 'bottom' : 'top';
}

function open(el: HTMLElement) {
  clearTimeout(openTimer); clearTimeout(closeTimer);
  if (!el.isConnected) return;
  const c = ensureCard();
  if (current !== el) {
    const body = contentOf(el);
    if (!body) return;
    c.replaceChildren(body);
  }
  current = el;
  try { if (c.matches(':popover-open')) c.hidePopover(); c.showPopover(); } catch { return; }
  place(c, el);
  // pictures change the card's height as they arrive: place it again
  for (const img of c.querySelectorAll('img')) if (!img.complete) img.addEventListener('load', () => { if (current === el) place(c, el); }, { once: true });
}

function close() {
  clearTimeout(openTimer); clearTimeout(closeTimer);
  if (!card || !current) return;
  current = null;
  warmUntil = Date.now() + WARM_FOR;
  try { card.hidePopover(); } catch { /* already hidden */ }
}

function scheduleOpen(el: HTMLElement) {
  clearTimeout(closeTimer);
  if (current === el) return;
  clearTimeout(openTimer);
  if (current || Date.now() < warmUntil) open(el);
  else openTimer = setTimeout(() => open(el), OPEN_AFTER);
}
function scheduleClose() {
  clearTimeout(openTimer); clearTimeout(closeTimer);
  closeTimer = setTimeout(close, CLOSE_AFTER);
}

export function initHoverCards() {
  if (started || typeof document === 'undefined') return;
  started = true;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = triggerOf(e.target);
    if (el && hasContent(el)) scheduleOpen(el);
  });
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'touch') return;
    const el = triggerOf(e.target);
    if (!el || el.contains(e.relatedTarget as Node) || card?.contains(e.relatedTarget as Node)) return;
    if (el === current) scheduleClose(); else if (!current) clearTimeout(openTimer);
  });
  // a press means the student has chosen: the link is going somewhere, the card isn't needed
  document.addEventListener('pointerdown', (e) => { if (!card?.contains(e.target as Node)) close(); }, true);
  document.addEventListener('focusin', (e) => {
    const el = triggerOf(e.target);
    if (el && hasContent(el) && el.matches(':focus-visible')) scheduleOpen(el);
  });
  document.addEventListener('focusout', (e) => { if (triggerOf(e.target) === current) close(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !current) return;
    e.preventDefault(); e.stopPropagation();
    close();
  }, true);
  addEventListener('scroll', () => { if (current) close(); }, { passive: true, capture: true });
  addEventListener('blur', close);
  document.addEventListener('astro:after-swap', close);
}
