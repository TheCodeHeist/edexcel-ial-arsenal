/* What's New: tells a student what changed since they were last here. The words are in src/data/whats-new.md.

   The newest version's number comes with /version.json, which every page asks for anyway (lib/update.ts). It isn't in
   the pages or their scripts, because then every new version would make all of them new (docs/decisions.md). The window
   and the words are downloaded only when it opens.

   A new version opens the window by itself once, with the manners in greet.ts, for students who have used the site
   before; someone new has nothing to catch up on. A version of small fixes (2.1.1) is only marked New in Settings
   (<html data-news>). Settings, the foot of the page and the search box open the window at any time. */
import { busy, greeted, quietPage, setGreeted, settled, GONE_AFTER } from '../greet';
import { newYearDue } from '../newYear';
import { runningVersion } from '../update';
import { store } from '../util';
import { compare, isBig } from './parse';

const KEY = 'whats-new';   // the newest version this browser has been shown
/** Set by the boot script on the first page of a visit, if the site had been used in this browser before. */
const returning = () => { try { return sessionStorage.getItem('arsenal-returning') !== null; } catch { return false; } };

let open = false;

/** Call it on every page, with the signal that fires when the page is left. */
export function whatsNew(signal: AbortSignal) {
  settled(signal, () => void look(signal));
}

async function look(signal: AbortSignal) {
  const now = (await runningVersion())?.release;
  if (!now || signal.aborted) return;
  const seen = store.get<string | null>(KEY, null);
  if (seen === null && !returning()) return store.set(KEY, now);
  if (seen !== null && compare(now, seen) <= 0) return;
  document.documentElement.setAttribute('data-news', '');
  if (isBig(seen, now) && quietPage() && !greeted() && !newYearDue() && !busy()) void openWhatsNew(signal);
}

/** Opens the window. With a signal, it was the site's idea: it stays shut if the student has moved on meanwhile. */
export async function openWhatsNew(signal?: AbortSignal) {
  if (open) return;
  open = true;
  try {
    const [{ mount, unmount }, { default: WhatsNew }] = await Promise.all([import('svelte'), import('../../components/news/WhatsNew.svelte')]);
    if (signal && (signal.aborted || greeted() || busy())) { open = false; return; }
    if (signal) setGreeted();
    const host = document.createElement('div');
    document.body.append(host);
    const app = mount(WhatsNew, {
      target: host,
      props: {
        onShown: (version: string) => { store.set(KEY, version); document.documentElement.removeAttribute('data-news'); },
        onClosed: () => { open = false; setTimeout(() => { void unmount(app); host.remove(); }, GONE_AFTER); },
      },
    });
  } catch {
    open = false;
    if (!signal) void import('../../components/ui/toast').then(({ toast }) => toast('Couldn’t load What’s New. Are you online?', { tone: 'bad' }));
  }
}

let started = false;
/** Once per tab: anything can open the window with an arsenal-whats-new event, or a [data-whats-new] button. */
export function initWhatsNew() {
  if (started) return;
  started = true;
  addEventListener('arsenal-whats-new', () => void openWhatsNew());
  document.addEventListener('click', (e) => { if ((e.target as Element | null)?.closest?.('[data-whats-new]')) void openWhatsNew(); });
}
