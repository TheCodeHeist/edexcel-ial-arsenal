/* Before first paint: restore palette, mode, perf, and surface (phone/tablet/desktop, respecting Desktop Mode). */
(function () {
  var r = document.documentElement, g = function (k, d) { try { var v = localStorage.getItem('arsenal-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  var m = g('mode', 'auto'); if (m !== 'light' && m !== 'dark') m = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  r.setAttribute('data-palette', g('palette', 'catppuccin')); r.setAttribute('data-mode', m);
  if (g('contrib-banner', true) === false) r.setAttribute('data-contrib-banner', 'off');
  var sp = g('surface', 'auto'), w = window.innerWidth, sf = 'desktop', dm = false;
  if (sp === 'app') sf = w <= 680 ? 'phone' : 'tablet';
  else if (sp !== 'desktop') {
    var c = matchMedia('(pointer: coarse)').matches, sw = Math.min(screen.width || w, screen.height || w), ua = navigator.userAgent || '';
    var ip = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
    if ((sw < 600 && w >= 800) || (c && !ip && w >= 980 && !/Android|iPhone|iPad|iPod|Mobile/i.test(ua))) { sf = 'desktop'; dm = true; }
    else if (w <= 640 || (c && w <= 760)) sf = 'phone';
    else if (c && w <= 1180) sf = 'tablet';
  }
  r.setAttribute('data-surface', sf); if (dm) r.setAttribute('data-desktop-mode', '1');
  var pf = g('perf', null);
  if (pf && typeof pf === 'object') {
    if (pf.glass === false) r.setAttribute('data-glass', 'off');
    if (pf.aurora === false) r.setAttribute('data-aurora', 'off');
    if (pf.reducedMotion === true) r.setAttribute('data-motion', 'reduced');
    if (pf.textScale === 'compact' || pf.textScale === 'large') r.setAttribute('data-text', pf.textScale);
  } else {
    var n = navigator, low = (n.connection && n.connection.saveData) || (n.deviceMemory && n.deviceMemory <= 4) || (n.hardwareConcurrency && n.hardwareConcurrency <= 4);
    if (low) { r.setAttribute('data-glass', 'off'); r.setAttribute('data-aurora', 'off'); }
  }
  /* the big rise-in plays on the first page of a visit only */
  try { if (!(pf && pf.reducedMotion) && !sessionStorage.getItem('arsenal-booted')) { r.classList.add('booting'); sessionStorage.setItem('arsenal-booted', '1'); setTimeout(function () { r.classList.remove('booting'); }, 1600); } } catch (e) {}
})();
