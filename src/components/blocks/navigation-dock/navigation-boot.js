// This inline script is built together with initial-model.js. It runs after
// the trusted server templates, before the hydrated dock can paint.
const root = document.documentElement;
const rail = document.querySelector('[data-nav-boot-rail]');
if (rail && root.dataset.ui === 'flat' && root.dataset.surface === 'phone') {
  try {
    const stored = localStorage.getItem('arsenal-' + NAV_KEY);
    if (stored !== null) {
      const templates = Array.from(rail.querySelectorAll('template[data-nav-boot-module]'));
      const modules = templates.map(t => ({id:t.dataset.navBootModule,href:t.dataset.href}));
      const initial = templates.filter(t=>t.dataset.initial==='1').map(t=>t.dataset.navBootModule);
      const raw = JSON.parse(stored);
      let previous = '';
      try { previous = JSON.parse(localStorage.getItem('arsenal-navigation-dock-route') || '""') || ''; } catch {}
      const selected = routeSelection(normalize(raw,modules.map(m=>m.id),initial),modules,rail.dataset.routeTab||'',location.pathname,location.hash,previous);
      const prefs = selected.prefs, ids = prefs.pages[prefs.page];
      const nav = rail.querySelector('.nav-dock'), slots = rail.querySelector('[data-nav-boot-slots]');
      for (const id of ids) {
        const t = templates.find(x=>x.dataset.navBootModule===id);
        if (!t) continue;
        const node = t.content.firstElementChild.cloneNode(true);
        if (prefs.display==='icons') node.querySelector('span')?.remove();
        if (prefs.display==='text') node.querySelector('svg')?.remove();
        node.classList.toggle('chosen',id===selected.active);
        if (node.tagName==='A' && id===selected.active) node.setAttribute('aria-current','page');
        slots.append(node);
      }
      const width = railWidth(ids.length,prefs.display);
      nav.dataset.display=prefs.display;
      nav.style.width='min(100%, '+width+'px)';
      nav.style.setProperty('--nav-rest-width',width+'px');
      nav.style.setProperty('--nav-painted-width',width+'px');
      const paged = prefs.dots && prefs.pages.length>1;
      if (paged) {
        const dots=rail.querySelector('[data-nav-boot-dots]'), dot=rail.querySelector('template[data-nav-boot-dot]');
        for (let i=0;i<prefs.pages.length;i++) {
          const node=dot.content.firstElementChild.cloneNode(true);
          node.setAttribute('aria-current',String(i===prefs.page));dots.append(node);
        }
        dots.classList.add('visible');
      }
      document.body.toggleAttribute('data-nav-paged',paged);
      root.setAttribute('data-nav-boot','');
      rail.hidden=false;
    }
  } catch { /* Blocked or unreadable storage: retain the ordinary server dock. */ }
}
