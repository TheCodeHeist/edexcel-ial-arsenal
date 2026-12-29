export type DisplayMode = 'icons' | 'text' | 'both';
export type DockAction = 'tools'|'papers'|'courses'|'search'|'booklet';
export type DockModule = { id: string; name: string; short: string; href?: string; action?:DockAction; icon: string; group: string };
export type DockSubject = { id:string;name:string;short:string;icon:string;papersHref:string;coursesHref:string;tools:{title:string;href:string}[] };
export type DockPrefs = { pages: string[][]; page: number; display: DisplayMode; dots: boolean };
export const MAX_PAGES = 3, MAX_SLOTS = 5;
export const NAV_KEY = 'navigation-dock-v1';
export const defaults = (ids: string[]): DockPrefs => ({ pages: [ids.slice(0, MAX_SLOTS)], page: 0, display: 'both', dots: true });
export function normalize(raw: unknown, valid: string[], initial: string[]): DockPrefs {
  const d = defaults(initial);
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<DockPrefs> & { slots?: string[] };
  const old = Array.isArray(r.pages) ? r.pages : Array.isArray(r.slots) ? [r.slots] : d.pages;
  const seen = new Set<string>(), carry: string[] = [];
  const alias=(id:unknown)=>typeof id==='string'&&valid.includes('papers')&&/^(chemistry|physics|biology|maths)-papers$/.test(id)?'papers':typeof id==='string'&&valid.includes('courses')&&/^(chemistry|physics|biology|maths)-courses$/.test(id)?'courses':id;
  const cleaned = old.slice(0, MAX_PAGES).map(pg => Array.isArray(pg) ? pg.map(alias).filter((id): id is string => typeof id === 'string' && valid.includes(id) && !seen.has(id) && !!seen.add(id)) : []);
  const oldIndex=Math.max(0,Number.isInteger(r.page)?r.page!:0);
  const selected = cleaned[oldIndex];
  const pages = cleaned.filter(pg => pg.length);
  for (const pg of pages) carry.push(...pg.splice(MAX_SLOTS));
  for (const id of carry) {
    let pg = pages.find(p => p.length < MAX_SLOTS);
    if (!pg && pages.length < MAX_PAGES) { pg = []; pages.push(pg); }
    pg?.push(id);
  }
  if (!pages.length) pages.push(...d.pages);
  return { pages, page: selected && pages.includes(selected) ? pages.indexOf(selected) : Math.min(cleaned.slice(0,oldIndex).filter(pg=>pg.length).length,pages.length-1), display: ['icons','text','both'].includes(r.display ?? '') ? r.display! : 'both', dots: r.dots !== false };
}
export function movePage(p: DockPrefs, from: number, to: number): DockPrefs {
  if (from < 0 || to < 0 || from >= p.pages.length || to >= p.pages.length || from === to) return p;
  const active = p.pages[p.page], pages = [...p.pages]; pages.splice(to,0,...pages.splice(from,1));
  return { ...p, pages, page: pages.indexOf(active) };
}
export function removePage(p: DockPrefs, i: number): DockPrefs {
  if (!p.pages.some((pg,j) => j !== i && pg.length)) return p;
  const current = p.pages[p.page], pages = p.pages.filter((_,j) => i !== j);
  return { ...p, pages, page: pages.includes(current) ? pages.indexOf(current) : Math.min(i,pages.length-1) };
}
export function addPage(p: DockPrefs): DockPrefs {
  if (p.pages.length >= MAX_PAGES || p.pages.some(pg => !pg.length)) return p;
  return { ...p, pages: [...p.pages,[]], page: p.pages.length };
}
export function pruneDraft(p: DockPrefs, initial: string[]): DockPrefs {
  const selected = p.pages[p.page], pages = p.pages.filter(pg => pg.length);
  if (!pages.length) return { ...p, ...defaults(initial), display:p.display, dots:p.dots };
  return { ...p, pages, page: pages.includes(selected) ? pages.indexOf(selected) : Math.min(p.page,pages.length-1) };
}
export function removeSlot(p: DockPrefs, index: number): DockPrefs {
  if (p.pages.flat().length <= 1) return p;
  const pages = p.pages.map((pg,i) => i === p.page ? pg.filter((_,j) => j !== index) : pg);
  return { ...p, pages };
}
export function placeModule(p: DockPrefs, id: string, target: number): DockPrefs {
  const current = p.pages[p.page], from = current.indexOf(id);
  if (target < 0 || target > current.length || (target === current.length && from < 0 && current.length >= MAX_SLOTS)) return p;
  const pages = p.pages.map(pg => [...pg]);
  if (from >= 0) { pages[p.page].splice(from,1); pages[p.page].splice(Math.min(target,pages[p.page].length),0,id); }
  else {
    for (let i=0;i<pages.length;i++) if (i !== p.page) pages[i] = pages[i].filter(x=>x!==id);
    if (target < current.length) pages[p.page][target] = id; else pages[p.page].push(id);
  }
  return { ...p, pages };
}
