/* Wishes students a happy New Year, once in each browser, from 1 to 7 January 2027 by their own clock.
   It opens by itself, so it keeps to pages where nobody is in the middle of something: the home page and the subject
   pages. Never a lab, a paper or a mock. It waits until the page has settled, and if a window is already open, or the
   student has started typing, it leaves it for the next page. The window and its drawing are only downloaded when it's
   about to open.
   After 7 January this does nothing and can be deleted, with src/components/news/NewYear.svelte, its
   Fireworks.svelte and its drawings. */
import { isPhone } from './surface';
import { store } from './util';

const KEY = 'new-year-2027';
const SETTLE = 1200;
/** How long after closing the window is taken out: past its exit (as in ui/alert-dialog/ask.ts). */
const GONE_AFTER = 700;

const inSeason = (d = new Date()) => d.getFullYear() === 2027 && d.getMonth() === 0 && d.getDate() <= 7;
const quietPage = () => /^\/(?:(?:physics|chemistry|biology|maths)\/?)?$/.test(location.pathname);
const busy = () => document.visibilityState !== 'visible'
  || !!document.querySelector('dialog[open], [popover]:popover-open')
  || !!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]');
const due = () => inSeason() && quietPage() && !store.get(KEY, false);

/** Call it on every page, with the signal that fires when the page is left. */
export function newYear(signal: AbortSignal) {
  if (!due()) return;
  let timer = 0;
  const wait = () => { timer = window.setTimeout(() => { if (!signal.aborted && due() && !busy()) void show(signal); }, SETTLE); };
  signal.addEventListener('abort', () => clearTimeout(timer));
  // a page that was prerendered on hover hasn't been opened yet
  if ((document as Document & { prerendering?: boolean }).prerendering) document.addEventListener('prerenderingchange', wait, { once: true, signal });
  else wait();
}

async function show(signal: AbortSignal) {
  const phone = isPhone();
  try {
    const [{ mount, unmount }, { default: NewYear }, { default: picture }] = await Promise.all([
      import('svelte'),
      import('../components/news/NewYear.svelte'),
      phone && innerHeight > innerWidth ? import('../components/news/new-year-2027/phone.svg?raw') : import('../components/news/new-year-2027/wide.svg?raw'),
    ]);
    if (signal.aborted || !due() || busy()) return;   // the student may have moved on while it loaded
    store.set(KEY, true);
    const host = document.createElement('div');
    document.body.append(host);
    const app = mount(NewYear, {
      target: host,
      props: { picture, phone, onClosed: () => setTimeout(() => { void unmount(app); host.remove(); }, GONE_AFTER) },
    });
  } catch { /* offline, or a file that didn't load: it's only a greeting */ }
}
