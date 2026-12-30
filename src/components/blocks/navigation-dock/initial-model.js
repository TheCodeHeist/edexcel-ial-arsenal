// Pure initial preferences, used both by the prepaint script and by the
// interactive dock. Keep runtime dependencies out of this file.
/** @typedef {import('./model').DockPrefs} DockPrefs */
/** @typedef {import('./model').DisplayMode} DisplayMode */
export const MAX_PAGES = 3, MAX_SLOTS = 5;
export const NAV_KEY = 'navigation-dock-v1';
/** @param {number} count @param {DisplayMode} display */
export function railWidth(count, display) {
  const slots = Math.max(1, count);
  return slots * (display === 'icons' ? 44 : 62) + (slots - 1) * 3 + 10;
}
/** @param {string[]} ids @returns {DockPrefs} */
export function defaults(ids) {
  return { pages: [ids.slice(0, MAX_SLOTS)], page: 0, display: 'both', dots: true };
}
/** @param {unknown} raw @param {string[]} valid @param {string[]} initial @returns {DockPrefs} */
export function normalize(raw, valid, initial) {
  const d = defaults(initial);
  if (!raw || typeof raw !== 'object') return d;
  const r = /** @type {{pages?:unknown,slots?:unknown,page?:unknown,display?:unknown,dots?:unknown}} */(raw);
  const old = Array.isArray(r.pages) ? r.pages : Array.isArray(r.slots) ? [r.slots] : d.pages;
  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {string[]} */
  const carry = [];
  /** @param {unknown} id */
  const alias = id => typeof id==='string'&&valid.includes('papers')&&/^(chemistry|physics|biology|maths)-papers$/.test(id)?'papers':typeof id==='string'&&valid.includes('courses')&&/^(chemistry|physics|biology|maths)-courses$/.test(id)?'courses':id;
  const cleaned = old.slice(0, MAX_PAGES).map(pg => {
    /** @type {string[]} */
    const clean = [];
    if (Array.isArray(pg)) for (const value of pg) {
      const id = alias(value);
      if (typeof id === 'string' && valid.includes(id) && !seen.has(id)) {
        seen.add(id); clean.push(id);
      }
    }
    return clean;
  });
  const oldIndex = typeof r.page === 'number' && Number.isInteger(r.page) ? Math.max(0,r.page) : 0;
  const selected = cleaned[oldIndex];
  const pages = cleaned.filter(pg => pg.length);
  for (const pg of pages) carry.push(...pg.splice(MAX_SLOTS));
  for (const id of carry) {
    let pg = pages.find(p => p.length < MAX_SLOTS);
    if (!pg && pages.length < MAX_PAGES) { pg = []; pages.push(pg); }
    pg?.push(id);
  }
  if (!pages.length) pages.push(...d.pages);
  const display = r.display === 'icons' || r.display === 'text' || r.display === 'both' ? r.display : 'both';
  return { pages, page: selected && pages.includes(selected) ? pages.indexOf(selected) : Math.min(cleaned.slice(0,oldIndex).filter(pg=>pg.length).length,pages.length-1), display, dots:r.dots!==false };
}
/**
 * Pick the saved page for this route. A reload of the same route retains the
 * student's last manually selected page, even if another page has its shortcut.
 * @param {DockPrefs} prefs @param {{id:string,href?:string}[]} modules
 * @param {string} tab @param {string} path @param {string} hash @param {string} previousRoute
 */
export function routeSelection(prefs, modules, tab, path, hash, previousRoute) {
  const exact = modules.find(m=>m.href===path+hash || m.href===path && !hash);
  const category=/\/papers(?:\/|$)/.test(path)?'papers':/\/courses(?:\/|$)/.test(path)?'courses':tab;
  const wanted=exact?.id??category;
  const active=prefs.pages.some(pg=>pg.includes(wanted))?wanted:tab||wanted;
  const route=path+hash;
  const page=previousRoute!==route ? prefs.pages.findIndex(pg=>pg.includes(active)) : -1;
  return {active,route,prefs:page>=0&&page!==prefs.page?{...prefs,page}:prefs};
}
