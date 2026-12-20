/* The one rule for what kind of screen this is: 'phone', 'tablet' or 'desktop' (issue #136, step 1b).
   "Phone" everywhere on the site means data-surface="phone" on <html>, and this function is the only thing that
   decides it. surface.ts imports it, and the boot scripts get this same text pasted in front of them by
   src/lib/bootScript.ts, so the first paint and the live page can never disagree. That is also why it is plain,
   self-contained JavaScript with no imports: it has to run before anything else has loaded.

   pref is the student's choice in Settings: 'auto', 'app' (always the phone/tablet layout) or 'desktop'.
   - A phone turned sideways is still a phone.
   - Desktop Mode on a phone or an Android tablet (a wide window on a small or touch screen with a desktop user agent)
     gets the desktop layout, and is marked so the site can say why.
   - Otherwise: up to 640px wide, or a touch screen up to 760px, is a phone; a touch screen up to 1180px is a tablet. */
/** @param {string} pref @returns {{ surface: 'phone' | 'tablet' | 'desktop', desktopModeBypass: boolean }} */
export function arsenalSurface(pref) {
  var w = window.innerWidth;
  if (pref === 'desktop') return { surface: 'desktop', desktopModeBypass: false };
  if (pref === 'app') return { surface: w <= 680 ? 'phone' : 'tablet', desktopModeBypass: false };
  var coarse = matchMedia('(pointer: coarse)').matches;
  var sw = Math.min(screen.width || w, screen.height || w);
  var ua = navigator.userAgent || '';
  var iPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  // sideways: Desktop Mode also makes a phone's window wide, but wider than its screen is long (about 980px), or
  // taller than it is wide; turned sideways, the window is just the screen's long side
  if (coarse && sw < 600 && w > window.innerHeight && w <= Math.max(screen.width || 0, screen.height || 0)) {
    return { surface: 'phone', desktopModeBypass: false };
  }
  if ((sw < 600 && w >= 800) || (coarse && !iPad && w >= 980 && !/Android|iPhone|iPad|iPod|Mobile/i.test(ua))) {
    return { surface: 'desktop', desktopModeBypass: true };
  }
  if (w <= 640 || (coarse && w <= 760)) return { surface: 'phone', desktopModeBypass: false };
  if (coarse && w <= 1180) return { surface: 'tablet', desktopModeBypass: false };
  return { surface: 'desktop', desktopModeBypass: false };
}
