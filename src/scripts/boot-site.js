/* Before first paint: restore palette, mode, perf, accessibility, and surface (phone/tablet/desktop, respecting Desktop Mode). */
(function () {
  var r = document.documentElement, g = function (k, d) { try { var v = localStorage.getItem('arsenal-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  var m = g('mode', 'auto'); if (m !== 'light' && m !== 'dark') m = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  var pal = g('palette', null); if (!pal) pal = matchMedia('(prefers-contrast: more)').matches ? 'hc' : 'catppuccin';
  r.setAttribute('data-palette', pal); r.setAttribute('data-mode', m);
  if (g('contrib-banner', true) === false) r.setAttribute('data-contrib-banner', 'off');
  // a student who follows exams: the home page keeps room for their card instead of flashing the invitation (ExamTracker.svelte)
  var ex = g('exams', null); if (ex && ex.picked && ex.picked.length) r.setAttribute('data-exams', '');
  // the one surface rule (src/scripts/surface-rule.js), pasted in front of this script by src/lib/bootScript.ts
  var sr = arsenalSurface(g('surface', 'auto')), sf = sr.surface, dm = sr.desktopModeBypass, w = window.innerWidth;
  /* Kernel or the booklet was open beside the last page: make room now, so the page doesn't jump when it loads
     (sideWindow.svelte.ts, with the same limits; arsenalDockMin is ui/sidebar's, pasted in by bootScript.ts) */
  try {
    if (sf === 'desktop' && w >= arsenalDockMin.right && sessionStorage.getItem('arsenal-side')) {
      var dw = parseInt(g('booklet-dock-w', 0), 10);
      r.setAttribute('data-booklet-docked', '');
      if (dw > 0) r.style.setProperty('--db-dock-w', Math.round(Math.min(Math.max(dw, 320), Math.min(760, w * 0.6))) + 'px');
    }
  } catch (e) {}
  r.setAttribute('data-surface', sf); if (dm) r.setAttribute('data-desktop-mode', '1');
  var pf = g('perf', null);
  var osRm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (pf && typeof pf === 'object') {
    if (pf.glass === false) r.setAttribute('data-glass', 'off');
    if (pf.aurora === false) r.setAttribute('data-aurora', 'off');
    if (pf.reducedMotion === true) r.setAttribute('data-motion', 'reduced');
    if (pf.textScale === 'compact' || pf.textScale === 'large') r.setAttribute('data-text', pf.textScale);
  } else {
    var n = navigator, low = (n.connection && n.connection.saveData) || (n.deviceMemory && n.deviceMemory <= 4) || (n.hardwareConcurrency && n.hardwareConcurrency <= 4);
    if (low || matchMedia('(prefers-reduced-transparency: reduce)').matches) r.setAttribute('data-glass', 'off');
    if (low) { r.setAttribute('data-aurora', 'off'); r.setAttribute('data-lite', ''); }   // data-lite: flat.css, "motion"
    if (osRm) r.setAttribute('data-motion', 'reduced');
  }
  var a11y = g('a11y', null);
  if (a11y && typeof a11y === 'object') {
    if (typeof a11y.textSize === 'number' && a11y.textSize !== 100) {
      r.setAttribute('data-a11y-text', String(a11y.textSize));
      r.style.setProperty('--a11y-scale', String(a11y.textSize / 100));
    }
    if (a11y.font === 'dyslexia') r.setAttribute('data-font', 'dyslexia');
    if (a11y.spacing === 'relaxed') r.setAttribute('data-spacing', 'relaxed');
    if (a11y.colorBlind === true) r.setAttribute('data-colorblind', 'on');
    if (a11y.readAsText === true) r.setAttribute('data-read-text', 'on');
  }
  /* has this browser used the site before this visit? Asked before anything on the page saves something (lib/whatsNew) */
  try { if (!sessionStorage.getItem('arsenal-visit')) { sessionStorage.setItem('arsenal-visit', '1'); for (var i = 0; i < localStorage.length; i++) if (localStorage.key(i).indexOf('arsenal-') === 0) { sessionStorage.setItem('arsenal-returning', '1'); break; } } } catch (e) {}
  /* the big rise-in plays on the first page of a visit only */
  try { if (!osRm && !(pf && pf.reducedMotion) && !sessionStorage.getItem('arsenal-booted')) { r.classList.add('booting'); sessionStorage.setItem('arsenal-booted', '1'); setTimeout(function () { r.classList.remove('booting'); }, 1600); } } catch (e) {}
})();
