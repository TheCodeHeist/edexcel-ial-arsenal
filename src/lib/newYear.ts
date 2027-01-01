/* Wishes students a happy New Year, once in each browser, from 1 to 7 January 2027 by their own clock, with the manners
   in greet.ts. The window and its drawing are only downloaded when it's about to open.
   After 7 January this does nothing and can be deleted, with src/components/news/NewYear.svelte, its
   Fireworks.svelte and drawings, and whatsNew's look at newYearDue(). */
import { busy, greeted, quietPage, setGreeted, settled, GONE_AFTER } from './greet';
import { isPhone } from './surface';
import { store } from './util';

const KEY = 'new-year-2027';
const inSeason = (d = new Date()) => d.getFullYear() === 2027 && d.getMonth() === 0 && d.getDate() <= 7;
/** Whether this browser still has its New Year wishes to come. */
export const newYearDue = () => inSeason() && !store.get(KEY, false);
const ready = () => newYearDue() && quietPage() && !greeted() && !busy();

/** Call it on every page, with the signal that fires when the page is left. */
export function newYear(signal: AbortSignal) {
  if (newYearDue() && quietPage()) settled(signal, () => { if (ready()) void show(signal); });
}

async function show(signal: AbortSignal) {
  const phone = isPhone();
  try {
    const [{ mount, unmount }, { default: NewYear }, { default: picture }] = await Promise.all([
      import('svelte'),
      import('../components/news/NewYear.svelte'),
      phone && innerHeight > innerWidth ? import('../components/news/new-year-2027/phone.svg?raw') : import('../components/news/new-year-2027/wide.svg?raw'),
    ]);
    if (signal.aborted || !ready()) return;   // the student may have moved on while it loaded
    store.set(KEY, true);
    setGreeted();
    const host = document.createElement('div');
    document.body.append(host);
    const app = mount(NewYear, {
      target: host,
      props: { picture, phone, onClosed: () => setTimeout(() => { void unmount(app); host.remove(); }, GONE_AFTER) },
    });
  } catch { /* offline, or a file that didn't load: it's only a greeting */ }
}
