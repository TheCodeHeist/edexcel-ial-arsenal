/* The question-size buttons (− 100% +, in each question's header; blocks/question-card Sizer). The questions are
   pictures shown at printed size, about 800px wide, so on a wide screen they leave a band of empty card beside them.
   A student can make them bigger, up to 150%: the crops are cut at 150 dpi, which is 1.5 times print size on screen,
   so anything bigger would only blur. They never grow wider than the card (question-card.css). The choice is kept
   for every page that shows questions; explorerBoot.ts sets it before a paper or topic page is drawn, so the question
   doesn't jump. Phones don't get the buttons: a question there is already as wide as the screen, and a tap enlarges
   it (cropZoom.ts).

   Two kinds of button share the choice. The Astro pages' buttons are plain markup ([data-size]), so one click
   listener here serves them all and apply() rewrites their label. The Svelte pages (the bank, mocks) draw their own
   and follow the 'arsenal:crop-size' event, since apply() can't reach buttons Svelte draws later. */

const KEY = 'arsenal-question-size';
export const SIZE_STEPS = [1, 1.25, 1.5];
const EVENT = 'arsenal:crop-size';
let current: number | undefined;
let mounted = false;

export function readCropSize(): number {
  if (current !== undefined) return current;
  try {
    const z = parseFloat(localStorage.getItem(KEY) ?? '');
    return SIZE_STEPS.includes(z) ? z : 1;
  } catch {
    return 1;
  }
}

function apply(z: number) {
  const root = document.documentElement;
  if (z === 1) root.style.removeProperty('--crop-z');
  else root.style.setProperty('--crop-z', String(z));
  const pct = `${Math.round(z * 100)}%`;
  for (const g of document.querySelectorAll<HTMLElement>('.pq-size')) {
    const v = g.querySelector<HTMLButtonElement>('[data-size="0"]');
    if (v) {
      v.textContent = pct;
      v.setAttribute('aria-label', `Question size: ${pct}. Back to printed size`);
      v.disabled = z === 1;
    }
    const less = g.querySelector<HTMLButtonElement>('[data-size="-1"]');
    const more = g.querySelector<HTMLButtonElement>('[data-size="1"]');
    if (less) less.disabled = z === SIZE_STEPS[0];
    if (more) more.disabled = z === SIZE_STEPS[SIZE_STEPS.length - 1];
  }
}

/** Set the size for every question on the page, and keep it for next time. */
export function setCropSize(z: number) {
  current = z;
  apply(z);
  document.dispatchEvent(new CustomEvent(EVENT, { detail: z }));
  try {
    if (z === 1) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(z));
  } catch { /* private window: the size lasts until the page is left */ }
}

/** One step bigger (1), smaller (-1), or back to printed size (0). */
export function stepCropSize(d: number) {
  const z = readCropSize();
  const i = SIZE_STEPS.indexOf(z);
  setCropSize(d === 0 ? 1 : SIZE_STEPS[Math.max(0, Math.min(SIZE_STEPS.length - 1, i + d))]);
}

/** Follow the size from a Svelte button; returns the cleanup. */
export function onCropSize(fn: (z: number) => void) {
  const h = (e: Event) => fn((e as CustomEvent<number>).detail);
  document.addEventListener(EVENT, h);
  return () => document.removeEventListener(EVENT, h);
}

/** Start the size buttons on this page. Safe to call more than once. */
export function mountCropSize() {
  apply(readCropSize());
  if (mounted) return;
  mounted = true;
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.<HTMLButtonElement>('.pq-size [data-size]');
    if (b) stepCropSize(Number(b.dataset.size));
  });
}
