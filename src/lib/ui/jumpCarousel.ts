/* The question jumper's carousel (paper and mock pages): arrows at each end of a sideways-scrolling strip.
   Hover an arrow and the strip glides that way, faster the longer you stay; click it for a page's worth.
   Each arrow shows only while there's more beyond its edge; ordinary carousels also fade that edge.

   Markup: .q-jump-track > button.q-jump-arrow[data-dir="-1"], .q-jump-list, button.q-jump-arrow[data-dir="1"]
   Any other row of sideways pills uses it too, with its own class names passed in (the owner's rule: a pill row that
   overflows gets arrows at both ends, never a scrollbar). The generic version is .car-track / .car-list / .car-arrow,
   styled in src/components/ui/carousel/carousel.css (the unit pills and the Formula & Data Booklet's tabs use it). */

const reduced = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

const resizeCallbacks = new WeakMap<Element, () => void>();
let resizeObserver: ResizeObserver | undefined;
function observeResize(element: Element, update: () => void) {
  resizeObserver ??= new ResizeObserver(entries => {
    const updates = new Set(entries.map(entry => resizeCallbacks.get(entry.target)));
    for (const refresh of updates) refresh?.();
  });
  resizeCallbacks.set(element, update);
  resizeObserver.observe(element);
}
function unobserveResize(element: Element) {
  resizeObserver?.unobserve(element);
  resizeCallbacks.delete(element);
}

let fillPixel: CanvasRenderingContext2D | null | undefined;

/** Match the painted stage or drawer without duplicating its theme tokens.
 *  Real option surfaces are flat; a caller with non-flat paint can set
 *  --car-option-edge-fill explicitly. No geometry or color reads on scroll. */
function optionSurface(list: HTMLElement) {
  const colors: string[] = [];
  for (let node: HTMLElement | null = list; node; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor;
    if (color === 'transparent' || color === 'rgba(0, 0, 0, 0)') continue;
    colors.push(color);
    if (!color.startsWith('rgba(') && !color.includes('/')) break;
  }
  if (colors.length <= 1) return colors[0];
  if (fillPixel === undefined) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    fillPixel = canvas.getContext('2d', { willReadFrequently: true });
  }
  if (!fillPixel) return colors[0];
  fillPixel.clearRect(0, 0, 1, 1);
  fillPixel.globalCompositeOperation = 'destination-over';
  for (const color of colors) {
    fillPixel.fillStyle = color;
    fillPixel.fillRect(0, 0, 1, 1);
  }
  const [r, g, b, a] = fillPixel.getImageData(0, 0, 1, 1).data;
  return a === 255 ? `rgb(${r}, ${g}, ${b})` : colors[0];
}

export function carousel(track: HTMLElement, sel: { list: string; arrow: string; rtl?: boolean } = { list: '.q-jump-list', arrow: '.q-jump-arrow' }): { destroy(): void } {
  const list = track.querySelector<HTMLElement>(sel.list);
  const arrows = [...track.querySelectorAll<HTMLButtonElement>(sel.arrow)];
  if (!list) return { destroy() {} };

  const labOptions = track.hasAttribute('data-carousel-lab');
  const root = document.documentElement;
  let sign = 1, max = 0, measured = false;
  const update = () => {
    if (!measured) return;
    const logical = list.scrollLeft * sign;
    track.toggleAttribute('data-prev', logical > 2);
    track.toggleAttribute('data-next', logical < max - 2);
  };
  const measure = () => {
    measured = true;
    sign = sel.rtl && getComputedStyle(list).direction === 'rtl' ? -1 : 1;
    max = list.scrollWidth - list.clientWidth;
    if (labOptions && max > 2 && root.dataset.surface === 'phone' && root.dataset.ui === 'flat') {
      // The list may have its own margins within the wrapper. Cover the actual
      // scrollport, not those margins, and leave the options' layout alone.
      const bounds = track.getBoundingClientRect(), viewport = list.getBoundingClientRect();
      for (const [edge, offset] of Object.entries({
        top: viewport.top - bounds.top,
        right: bounds.right - viewport.right,
        bottom: bounds.bottom - viewport.bottom,
        left: viewport.left - bounds.left,
      })) track.style.setProperty(`--car-option-inset-${edge}`, `${offset}px`);
      const fill = optionSurface(list);
      if (fill) track.style.setProperty('--car-option-local-fill', fill);
      else track.style.removeProperty('--car-option-local-fill');
    }
    update();
  };

  // hover: glide, starting slow (0.25 px/ms) and building to 1.1 px/ms over about a second
  let raf = 0, dir = 0, since = 0, last = 0;
  const step = (t: number) => {
    const dt = Math.min(48, t - last); last = t;
    const speed = Math.min(1.1, 0.25 + (t - since) / 1200);
    list.scrollLeft += sign * dir * speed * dt;
    const logical = list.scrollLeft * sign;
    if ((dir < 0 && logical <= 0) || (dir > 0 && logical >= max)) return stop();
    raf = requestAnimationFrame(step);
  };
  const start = (d: number) => {
    stop(); dir = d;
    list.style.scrollSnapType = 'none';   // snapping fights a gliding scroll
    since = last = performance.now();
    raf = requestAnimationFrame(step);
  };
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0; dir = 0;
    list!.style.scrollSnapType = '';
  }

  const off: (() => void)[] = [];
  const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
    el.addEventListener(type, fn, opts);
    off.push(() => el.removeEventListener(type, fn, opts));
  };

  for (const a of arrows) {
    const d = Number(a.dataset.dir) || 1;
    // only a mouse or pen hovering: a tap fires pointerenter too, and that would race the click
    on(a, 'pointerenter', (e) => { if (e.pointerType !== 'touch' && !reduced()) start(d); });
    on(a, 'pointerleave', stop);
    on(a, 'click', () => {
      stop();
      list.scrollBy({ left: sign * d * Math.max(120, list.clientWidth * 0.8), behavior: reduced() ? 'auto' : 'smooth' });
    });
  }
  on(list, 'scroll', update, { passive: true });

  const observed = new Set<Element>();
  const syncChoices = () => {
    const current = new Set([list, ...list.children, ...(labOptions ? [track] : [])]);
    for (const element of observed) {
      if (!current.has(element)) { unobserveResize(element); observed.delete(element); }
    }
    for (const element of current) {
      if (!observed.has(element)) { observed.add(element); observeResize(element, measure); }
    }
  };
  const mo = new MutationObserver(() => {
    syncChoices();
    if (measured) measure();
  });
  mo.observe(list, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'dir'] });
  const rootChanges = [...(sel.rtl ? ['dir'] : []), ...(labOptions ? ['data-mode', 'data-palette', 'data-surface', 'data-ui'] : [])];
  if (rootChanges.length) mo.observe(root, { attributes: true, attributeFilter: rootChanges });
  syncChoices();

  return { destroy() {
    stop();
    for (const element of observed) unobserveResize(element);
    mo.disconnect();
    off.forEach((f) => f());
  } };
}
