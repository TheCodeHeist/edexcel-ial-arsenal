/* Tells a student when a newer version of the site is live than the one their tab is running. Pages come fresh from the
   network each time one loads, so only a tab that has stayed open falls behind: it runs old code, and the files it has
   still to load may be gone from the server.
   A tab notes the live version (/version.json) when it opens and looks again when it's come back to, at most every few
   minutes. It never refreshes by itself, and says nothing while a mock is being sat. */
/** `release` is the newest version in What's New (lib/whatsNew). */
export interface Version { id: string; at: string; release?: string }

const EVERY = 10 * 60_000;
const KEY = 'arsenal-version';   // this tab's version, for when the browser unloads a tab and brings back the old page
let mine: Version | null = null;
let last = 0;
let hushed = '';                 // a version the student said "Later" to

async function live(): Promise<Version | null> {
  try {
    const r = await fetch('/version.json', { cache: 'no-store' });
    if (!r.ok) return null;
    const v = await r.json() as Version;
    return typeof v?.id === 'string' ? v : null;
  } catch { return null; }
}

/** 'new': a newer version is live. 'same': up to date. 'offline': couldn't find out. */
export async function checkVersion(): Promise<{ state: 'new' | 'same' | 'offline'; version: Version | null }> {
  const v = navigator.onLine ? await live() : null;
  if (!v) return { state: 'offline', version: mine };
  last = Date.now();
  if (!mine) note(v);
  return { state: v.id === mine!.id ? 'same' : 'new', version: v };
}
/** The version this tab is running: asked once, then remembered. Null when it can't be found out. */
export const runningVersion = async () => mine ?? (await checkVersion()).version;
function note(v: Version) { mine = v; try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked */ } }

/** Loads the page again. `all`: after throwing away the copies of pages and files this browser kept for offline use, for
    when something looks wrong. Scores, chats, answers and settings are kept somewhere else and aren't touched. */
export async function refresh(all = false) {
  if (all) {
    try { for (const k of await caches.keys()) if (k.startsWith('ial-')) await caches.delete(k); } catch { /* no caches here */ }
    try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch { /* none, or no network */ }
  }
  location.reload();
}

async function look(force = false) {
  if (document.visibilityState !== 'visible' || (!force && Date.now() - last < EVERY)) return;
  const { state, version } = await checkVersion();
  if (state === 'new' && version && version.id !== hushed && !document.querySelector('.mock-bar')) offer(version);
}

/* A toast that stays until it's answered, and stays across page swaps: news about the whole site. */
let offered = false;
function offer(v: Version) {
  if (offered) return;
  offered = true;
  void import('../components/ui/toast').then(({ toast }) => toast(
    'The site has been updated. Refresh to get the newest version: your saved answers, chats and scores stay.',
    {
      id: 'site-update', duration: Infinity, keep: true,
      action: { label: 'Refresh', run: () => void refresh() },
      cancel: { label: 'Later', run: () => { hushed = v.id; } },
      onClose: () => { offered = false; },
    },
  ));
}

let started = false;
export function initUpdates() {
  if (started) return;
  started = true;
  const start = async () => {
    // a tab the browser had unloaded can come back with its old page: then what it ran before still counts
    if ((document as { wasDiscarded?: boolean }).wasDiscarded) {
      try { mine = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { /* storage blocked */ }
    }
    if (mine) void look(true); else void checkVersion();
  };
  // after the page has settled: it's never urgent
  if (document.readyState === 'complete') setTimeout(start, 1500); else addEventListener('load', () => setTimeout(start, 1500), { once: true });
  document.addEventListener('visibilitychange', () => void look());
  addEventListener('online', () => void look());
  addEventListener('pageshow', (e) => { if (e.persisted) void look(); });
  setInterval(() => void look(), EVERY);
  // a part of the page that failed to load is usually one that the new version replaced
  addEventListener('vite:preloadError', () => void look(true));
}

/* One note, once, for someone who had chosen the Classic design: it's gone, and nothing of theirs went with it. The key
   is Classic's old switch, which nothing else reads any more. */
export function noteMove() {
  let had: string | null = null;
  try { had = localStorage.getItem('arsenal-layout'); localStorage.removeItem('arsenal-layout'); } catch { /* storage blocked */ }
  if (had !== '"classic"') return;
  void import('../components/ui/toast').then(({ toast }) => toast(
    'This is the new design. The classic one has retired. Your progress, answers and settings are all still here.',
    { id: 'design-moved', duration: Infinity, keep: true, action: { label: 'Got it', run: () => {} } },
  ));
}
