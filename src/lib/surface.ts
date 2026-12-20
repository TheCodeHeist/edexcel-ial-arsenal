/* Surface detection engine: classifies the current viewport as 'phone', 'tablet', or 'desktop'
   while respecting mobile browser "Desktop Mode" bypasses.
   - Stored override key: arsenal-surface ('auto' | 'app' | 'desktop') in localStorage.
   - The rule itself is src/scripts/surface-rule.js, the only definition of "phone" on the site (#136 step 1b).
     The boot scripts run that same rule before first paint (src/lib/bootScript.ts), so there is no layout flash;
     this module keeps data-surface updated on resize / orientationchange and lets components follow it.
   - Components never test the window's width to decide "is this a phone": they read data-surface, or use
     isPhone() / watchSurface() below. (CSS width queries that only reflow content to fit are fine.) */

import { store } from './util';
import { arsenalSurface } from '../scripts/surface-rule.js';

export type Surface = 'phone' | 'tablet' | 'desktop';
export type SurfacePref = 'auto' | 'app' | 'desktop';

export interface SurfaceState {
  surface: Surface;
  pref: SurfacePref;
  desktopModeBypass: boolean;
}

let pref: SurfacePref = 'auto';
let surface: Surface = 'desktop';
let desktopModeBypass = false;
const listeners = new Set<(s: SurfaceState) => void>();
let started = false;

/** What kind of screen this is, by the site's one rule (src/scripts/surface-rule.js, shared with the boot scripts). */
export function detectSurface(override: SurfacePref = pref): { surface: Surface; desktopModeBypass: boolean } {
  if (typeof window === 'undefined') return { surface: 'desktop', desktopModeBypass: false };
  return arsenalSurface(override);
}

function apply() {
  if (typeof document === 'undefined') return;
  const res = detectSurface(pref);
  surface = res.surface;
  desktopModeBypass = res.desktopModeBypass;
  const root = document.documentElement;
  root.setAttribute('data-surface', surface);
  if (desktopModeBypass) root.setAttribute('data-desktop-mode', '1');
  else root.removeAttribute('data-desktop-mode');
  const snap = getSurface();
  listeners.forEach((f) => f(snap));
}

function load() {
  const saved = store.get<string>('surface', 'auto');
  pref = saved === 'app' || saved === 'desktop' ? saved : 'auto';
}

export function getSurface(): SurfaceState {
  if (!started && typeof window !== 'undefined') {
    load();
    const res = detectSurface(pref);
    surface = res.surface;
    desktopModeBypass = res.desktopModeBypass;
  }
  return { surface, pref, desktopModeBypass };
}

export function setSurfacePref(next: SurfacePref) {
  pref = next;
  store.set('surface', pref);
  apply();
}

export function onSurface(f: (s: SurfaceState) => void) {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

export function initSurface() {
  if (started || typeof window === 'undefined') return;
  started = true;
  load();
  let raf = 0;
  const schedule = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      apply();
    });
  };
  addEventListener('resize', schedule, { passive: true });
  addEventListener('orientationchange', schedule, { passive: true });
  addEventListener('storage', (e) => {
    if (e.key === 'arsenal-surface') { load(); apply(); }
  });
  addEventListener('pageshow', (e) => {
    if (e.persisted) { load(); apply(); }
  });
  try {
    matchMedia('(pointer: coarse)').addEventListener('change', schedule);
  } catch { /* older Safari */ }
  apply();
}

/** True on a phone, by the site's one rule. Read it when needed; use watchSurface() to follow changes. */
export function isPhone(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.surface === 'phone';
}

/** Calls f now and whenever the surface changes (a resize, turning the phone, the Settings choice). Returns the
    function that stops it. */
export function watchSurface(f: (s: SurfaceState) => void): () => void {
  initSurface();
  f(getSurface());
  return onSurface(f);
}
