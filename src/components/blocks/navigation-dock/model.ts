export type DisplayMode = 'icons' | 'text' | 'both';
export type DockAction = 'tools'|'papers'|'courses'|'search'|'booklet';
export type DockModule = { id: string; name: string; short: string; href?: string; action?:DockAction; icon: string; group: string };
// Include the visible abbreviated label first for speech input and retain its full name.
export const moduleLabel = (m: DockModule, display: DisplayMode = 'both') =>
  display === 'icons' || m.name === m.short || m.name.endsWith(' '+m.short) ? m.name : m.short+' — '+m.name;
export type DockSubject = { id:string;name:string;short:string;icon:string;papersHref:string;coursesHref:string;tools:{title:string;href:string}[] };
export type DockPrefs = { pages: string[][]; page: number; display: DisplayMode; dots: boolean };
import { MAX_PAGES, MAX_SLOTS, defaults } from './initial-model.js';
export { MAX_PAGES, MAX_SLOTS, NAV_KEY, railWidth, defaults, normalize, routeSelection } from './initial-model.js';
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
