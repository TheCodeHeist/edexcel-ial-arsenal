/* Shared left-hand explorer dock controller for client-rendered flat views (Mock paper and Question bank).
   Uses the exact same preference ('paper-tree-hidden'), <html data-explorer> attribute, and --ex-top alignment as
   the server-rendered paper and topic pages, and cleans up cleanly when a view leaves exam/results mode or unmounts. */
import { store } from '../util';
import { onSurface } from '../surface';

export interface ExplorerDock {
  hide: () => void;
  dock: () => void;
  destroy: () => void;
}

export function mountExplorerDock(onDockChange?: (docked: boolean) => void): ExplorerDock {
  const root = document.documentElement;
  const canvas = document.querySelector<HTMLElement>('.flat .canvas');
  if (!canvas) return { hide: () => {}, dock: () => {}, destroy: () => {} };

  let hidden = store.get<boolean>('paper-tree-hidden', false);
  const wide = () => root.dataset.surface === 'desktop' && innerWidth >= 1024;
  const fit = () => {
    const on = wide() && !hidden;
    if (on === root.hasAttribute('data-explorer')) return;
    const was = getComputedStyle(canvas).overflowY === 'auto';
    const y = was ? canvas.scrollTop : scrollY;
    root.toggleAttribute('data-explorer', on);
    const now = getComputedStyle(canvas).overflowY === 'auto';
    if (now !== was) { if (now) canvas.scrollTop = y; else scrollTo(0, y); }
    onDockChange?.(on);
  };
  const place = () => root.style.setProperty('--ex-top', `${canvas.getBoundingClientRect().top}px`);

  const ro = new ResizeObserver(place);
  ro.observe(canvas);
  const onResize = () => { fit(); place(); };
  const offSurface = onSurface(onResize);
  const sync = () => { hidden = store.get<boolean>('paper-tree-hidden', hidden); fit(); place(); };
  const onPageshow = (e: PageTransitionEvent) => { if (e.persisted) sync(); };
  const onStorage = (e: StorageEvent) => { if (e.key === 'arsenal-paper-tree-hidden') sync(); };

  addEventListener('resize', onResize);
  addEventListener('pageshow', onPageshow);
  document.addEventListener('prerenderingchange', sync);
  addEventListener('storage', onStorage);
  fit();
  place();

  const setHidden = (h: boolean) => {
    const restore = h && !!document.getElementById('pq-ex')?.contains(document.activeElement);
    hidden = h;
    store.set('paper-tree-hidden', h);
    fit();
    if (restore) requestAnimationFrame(() => document.querySelector<HTMLElement>('.pq-which')?.focus());
  };
  return {
    hide: () => setHidden(true),
    dock: () => setHidden(false),
    destroy: () => {
      ro.disconnect();
      offSurface();
      removeEventListener('resize', onResize);
      removeEventListener('pageshow', onPageshow);
      document.removeEventListener('prerenderingchange', sync);
      removeEventListener('storage', onStorage);
      root.removeAttribute('data-explorer');
      root.removeAttribute('data-ex-open');
    },
  };
}
