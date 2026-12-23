/* Before first paint: restore palette, mode, perf, accessibility, and surface (phone/tablet/desktop, respecting Desktop Mode). */
(function () {
  var r = document.documentElement, g = function (k, d) { try { var v = localStorage.getItem('arsenal-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  var m = g('mode', 'auto'); if (m !== 'light' && m !== 'dark') m = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  var pal = g('palette', null); if (!pal) pal = matchMedia('(prefers-contrast: more)').matches ? 'hc' : 'catppuccin';
  r.setAttribute('data-palette', pal); r.setAttribute('data-mode', m);
  // a lab that has moved into the redesign is marked by Sim.astro (src/data/nextLabs.ts): go to its /next/ page before
  // the first paint. The address is built from this page's own path, never read from the document.
  if (r.hasAttribute('data-next-lab') && g('layout', null) === 'next') {
    var lp = location.pathname.replace(/\/{2,}/g, '/'); if (lp.slice(-1) !== '/') lp += '/';
    try { r.style.visibility = 'hidden'; location.replace('/next' + lp + location.search + location.hash); return; } catch (e) { r.style.visibility = ''; }
  }
  if (g('layout', null) === 'next') r.setAttribute('data-lab-ui', 'flat');   // the redesign's look (src/styles/flat-lab.css)
  // the one surface rule (src/scripts/surface-rule.js), pasted in front of this script by src/lib/bootScript.ts
  var sr = arsenalSurface(g('surface', 'auto')), sf = sr.surface, dm = sr.desktopModeBypass;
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
    if (low) r.setAttribute('data-aurora', 'off');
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
  if (!osRm && !(pf && pf.reducedMotion)) { r.classList.add('booting'); setTimeout(function () { r.classList.remove('booting'); }, 1400); }
})();
