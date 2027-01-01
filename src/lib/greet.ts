/* Windows that open by themselves (New Year's wishes, What's New) share these manners: only on a page where nobody is in
   the middle of something, never over another window or while a student is typing, and one of them a visit at most.
   A window the student opens doesn't count. */

/** How long a page gets to settle first. */
export const SETTLE = 1200;
/** How long after closing a window is taken out: past its exit (as in ui/alert-dialog/ask.ts). */
export const GONE_AFTER = 700;

/** The home page and the subject pages. Never a lab, a paper, a mock or a lesson. */
export const quietPage = () => /^\/(?:(?:physics|chemistry|biology|maths)\/?)?$/.test(location.pathname);

export const busy = () => document.visibilityState !== 'visible'
  || !!document.querySelector('dialog[open], [popover]:popover-open')
  || !!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]');

const KEY = 'arsenal-greeted';   // sessionStorage: this visit has had its window
export const greeted = () => { try { return sessionStorage.getItem(KEY) !== null; } catch { return false; } };
export const setGreeted = () => { try { sessionStorage.setItem(KEY, '1'); } catch { /* storage blocked */ } };

/** Runs `then` once the page has settled, unless it's left first (`signal`). A page prerendered on hover hasn't been
    opened yet, so its wait starts when it is. */
export function settled(signal: AbortSignal, then: () => void) {
  let timer = 0;
  const wait = () => { timer = window.setTimeout(() => { if (!signal.aborted) then(); }, SETTLE); };
  signal.addEventListener('abort', () => clearTimeout(timer));
  if ((document as Document & { prerendering?: boolean }).prerendering) document.addEventListener('prerenderingchange', wait, { once: true, signal });
  else wait();
}
