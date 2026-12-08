/* Solving a past paper on its page: the "Solve" switch, the student's answers, and their marks. One shared store
   for every island on the page (each part's answer area, the top switch, the bottom marking bar).

   Answers are kept per paper in this browser only (localStorage 'arsenal-solve-<paper id>'); nothing leaves it
   except what the student sends to their own AI when they ask Kernel to mark. Each part's answer area registers
   itself here, so the bottom bar can mark the whole paper without the page passing every part to it twice. */
import { SvelteMap } from 'svelte/reactivity';
import type { PartKind } from './types';
import type { KContext } from '../kernel/store.svelte';
import type { BgCrop, Ink } from './ink';
import { store } from '../util';

export type Letter = 'A' | 'B' | 'C' | 'D';
export type AnswerMode = 'type' | 'write';

export interface Result {
  got: number;
  max: number;
  by: 'auto' | 'kernel' | 'self';   // the MCQ key, Kernel, or the student with the mark scheme
  feedback?: string;                // Kernel's, Markdown with LaTeX
  rev: number;                      // the answer's revision it marked; an edit since makes it stale
  noMs?: boolean;                   // marked without an official mark scheme (Kernel's own working)
  at: number;
}

export interface Answer {
  pick?: Letter;
  text?: string;
  ink?: Ink;
  mode?: AnswerMode;
  rev: number;                      // bumped on every edit
  result?: Result;
}

/** What a part's answer area tells the store about itself. */
export interface PartInfo {
  key: string;          // the part's label, unique within the paper: '13(b)(ii)'
  q: number;            // question number
  order: number;        // position on the page, for marking in order
  kind: PartKind;
  marks: number;
  answer?: Letter;      // MCQ key
  ctx: KContext;        // the question's crops and mark scheme, as Kernel sees them
  over: BgCrop[];       // the crops a student can write on (the part's lead-in and the part itself)
}

const KEY = (paper: string) => `solve-${paper}`;

export const solve = $state({
  on: false,
  paper: '',
  answers: {} as Record<string, Answer>,
  busy: {} as Record<string, 'prep' | 'read' | 'write'>,   // parts Kernel is marking now, and how far it's got
  errors: {} as Record<string, string>,     // the last marking error, by part
  saveError: false,                         // the browser refused to store more (quota)
  marking: null as null | { done: number; total: number; stop: () => void },
});

export const parts = new SvelteMap<string, PartInfo>();

let ready = false;
export function initSolve(paper: string) {
  if (ready) return;
  ready = true;
  solve.paper = paper;
  solve.on = store.get<boolean>('solve-on', false) === true;
  const saved = store.get<Record<string, Answer>>(KEY(paper), {});
  solve.answers = saved && typeof saved === 'object' ? saved : {};
  addEventListener('pagehide', () => flush());
  // another tab of the same paper saved: take its answers unless we have unsaved edits of our own
  addEventListener('storage', (e) => {
    if (e.key !== 'arsenal-' + KEY(paper) || timer) return;
    try { solve.answers = JSON.parse(e.newValue ?? '{}') ?? {}; } catch { /* ignore */ }
  });
  document.documentElement.toggleAttribute('data-solving', solve.on);
}

export function setSolveOn(on: boolean) {
  solve.on = on;
  store.set('solve-on', on);
  document.documentElement.toggleAttribute('data-solving', on);
}

let timer: ReturnType<typeof setTimeout> | null = null;
function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!solve.paper) return;
  try {
    const has = Object.keys(solve.answers).length;
    if (has) localStorage.setItem('arsenal-' + KEY(solve.paper), JSON.stringify(solve.answers));
    else localStorage.removeItem('arsenal-' + KEY(solve.paper));
    solve.saveError = false;
  } catch {
    solve.saveError = true;
  }
}
export function save(now = false) {
  if (timer) clearTimeout(timer);
  timer = null;
  if (now) flush(); else timer = setTimeout(flush, 500);
}

/** The answer for a part, created on first use (the reactive copy, so edits show everywhere). */
export function answerFor(key: string): Answer {
  return (solve.answers[key] ??= { rev: 0 });
}

/** Record an edit: bumps the revision (so a mark for the old answer shows as out of date) and saves. */
export function edited(key: string, change: (a: Answer) => void) {
  const a = answerFor(key);
  change(a);
  a.rev++;
  save();
}

export function setResult(key: string, r: Omit<Result, 'rev' | 'at'>, rev?: number) {
  const a = answerFor(key);
  a.result = { ...r, rev: rev ?? a.rev, at: Date.now() };
  save();
}

export function clearAnswers() {
  solve.answers = {};
  solve.errors = {};
  save(true);
}

/** Has the student written anything for this part? */
export function answered(a: Answer | undefined, kind: PartKind): boolean {
  if (!a) return false;
  if (kind === 'mcq') return !!a.pick;
  return !!(a.text?.trim() || a.ink?.strokes.length);
}

export const stale = (a: Answer | undefined) => !!a?.result && a.result.rev !== a.rev;

/** Totals for the bar: parts answered, and marks scored out of the marks of the parts that have a current mark. */
export function totals() {
  let answeredN = 0, got = 0, max = 0, marked = 0;
  for (const p of parts.values()) {
    const a = solve.answers[p.key];
    if (answered(a, p.kind)) answeredN++;
    if (a?.result && !stale(a)) { got += a.result.got; max += a.result.max; marked++; }
  }
  return { answered: answeredN, parts: parts.size, got, max, marked };
}

/* ---------- the pen: one set of choices for every pad on the page, remembered ---------- */

export type PadTool = 'pen' | 'hi' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'erase' | 'lasso';
interface InkPrefs { tool: PadTool; color: number; hi: number; size: number; penOnly: boolean; penSeen: boolean; eraser: 'area' | 'stroke' }
const PREFS_DEFAULT: InkPrefs = { tool: 'pen', color: 0, hi: 0, size: 1, penOnly: false, penSeen: false, eraser: 'area' };
export const inkPrefs = $state<InkPrefs>({ ...PREFS_DEFAULT });
let prefsLoaded = false;
export function loadInkPrefs() {
  if (prefsLoaded) return;
  prefsLoaded = true;
  const s = store.get<Partial<InkPrefs>>('ink', {});
  Object.assign(inkPrefs, PREFS_DEFAULT, s && typeof s === 'object' ? s : {});
}
export function setInkPrefs(patch: Partial<InkPrefs>) {
  Object.assign(inkPrefs, patch);
  store.set('ink', { ...inkPrefs });
}
