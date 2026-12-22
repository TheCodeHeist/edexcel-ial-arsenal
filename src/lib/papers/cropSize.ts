/* The question-size buttons on the redesigned paper page (− 100% +, in each question's header). The questions are
   pictures shown at printed size, about 800px wide, so on a wide screen they leave a band of empty card beside them.
   A student can make them bigger, up to 150%: the crops are cut at 150 dpi, which is 1.5 times print size on screen,
   so anything bigger would only blur. They never grow wider than the card (flat.css .pq-sized). The choice is kept
   for every paper; explorerBoot.ts sets it before the page is drawn, so the question doesn't jump. Phones don't get
   the buttons: a question there is already as wide as the screen, and a tap enlarges it (cropZoom.ts). */

const KEY = 'arsenal-question-size';
const STEPS = [1, 1.25, 1.5];

function read(): number {
  try {
    const z = parseFloat(localStorage.getItem(KEY) ?? '');
    return STEPS.includes(z) ? z : 1;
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
    if (less) less.disabled = z === STEPS[0];
    if (more) more.disabled = z === STEPS[STEPS.length - 1];
  }
}

export function mountCropSize() {
  let z = read();
  apply(z);
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.<HTMLButtonElement>('.pq-size [data-size]');
    if (!b) return;
    const d = Number(b.dataset.size);
    const i = STEPS.indexOf(z);
    z = d === 0 ? 1 : STEPS[Math.max(0, Math.min(STEPS.length - 1, i + d))];
    apply(z);
    try {
      if (z === 1) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, String(z));
    } catch { /* private window: the size lasts until the page is left */ }
  });
}
