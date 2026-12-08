/* Handwriting for the answer pads on past-paper pages: the stroke model, drawing it, and turning it into a picture
   for Kernel to mark.

   Strokes live in pad units, not pixels: a pad is always W = 1000 units wide and as tall as it needs, so the same
   working redraws sharply at any width (phone, tablet, focus mode) and survives a rotate. Points are whole units
   with pressure 0–100, kept small because every paper's answers sit in localStorage.

   Pen strokes are outlines from perfect-freehand (the same ink Excalidraw and tldraw use): real pressure from a
   stylus, simulated from speed for a finger or mouse. */
import { getStroke } from 'perfect-freehand';

export const W = 1000;

/** 'path' is an even-width polyline: what a shape becomes once the area eraser has cut it. */
export type InkTool = 'pen' | 'hi' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'path';
/** Shapes are stored as two points: where the drag started and where it ended. */
export const SHAPES: readonly InkTool[] = ['line', 'arrow', 'rect', 'ellipse'];
export interface Stroke {
  t: InkTool;
  c: number;          // colour, an index into INKS (or HIGHLIGHTS for 'hi')
  s: number;          // size in pad units
  p: number[];        // x, y, pressure (0–100), repeated
  sim?: 1;            // pressure simulated (finger, mouse)
}
export type Paper = 'plain' | 'squared' | 'lined';
export interface Ink {
  h: number;          // height in pad units
  strokes: Stroke[];
  bg?: Paper;
  over?: boolean;     // drawn on top of the question's own crops
}

/** Pen colours: [on screen in light mode, on screen in dark mode, in the picture sent for marking]. 0 is plain ink. */
export const INKS: readonly (readonly [string, string, string, string])[] = [
  ['Ink', '#1d2433', '#eef1f7', '#111111'],
  ['Blue', '#1f5fd6', '#7fb0ff', '#1f5fd6'],
  ['Red', '#d23b3b', '#ff8a80', '#d23b3b'],
  ['Green', '#178a4c', '#6fdc9f', '#178a4c'],
];
export const HIGHLIGHTS: readonly (readonly [string, string])[] = [
  ['Yellow', '#ffd400'],
  ['Pink', '#ff6fb5'],
  ['Cyan', '#3fd7ff'],
];
export const SIZES = [3, 5, 8] as const;   // pen sizes, pad units (a 1000-unit pad ≈ a page's printed width)

export const blank = (h: number, bg: Paper = 'plain', over = false): Ink => ({ h, strokes: [], bg, ...(over ? { over } : {}) });

const freehand = (s: Stroke, last = true) => {
  const pts: number[][] = [];
  for (let i = 0; i < s.p.length; i += 3) pts.push([s.p[i], s.p[i + 1], s.p[i + 2] / 100]);
  return getStroke(pts, {
    size: s.s * 2, thinning: s.sim ? 0.5 : 0.65, smoothing: 0.5, streamline: 0.45,
    simulatePressure: !!s.sim, last,
    start: { taper: 0, cap: true }, end: { taper: 0, cap: true },
  });
};

/** Outline polygon → Path2D, smoothed with quadratic curves through the midpoints. */
function outline(points: number[][]): Path2D {
  const path = new Path2D();
  if (points.length < 2) return path;
  path.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % points.length];
    path.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  path.closePath();
  return path;
}

function polyline(s: Stroke): Path2D {
  const path = new Path2D();
  for (let i = 0; i < s.p.length; i += 3) (i ? path.lineTo : path.moveTo).call(path, s.p[i], s.p[i + 1]);
  return path;
}

/* A finished stroke never changes (every edit makes new stroke objects), so its outline is worked out once and kept:
   redrawing a long page, or the same page at another zoom, is then only filling paths, not re-running freehand. */
const paths = new WeakMap<Stroke, Path2D>();
function pathOf(s: Stroke, live: boolean): Path2D {
  const make = () => (s.t === 'hi' || s.t === 'path' ? polyline(s) : outline(freehand(s, !live)));
  if (live) return make();
  let p = paths.get(s);
  if (!p) paths.set(s, (p = make()));
  return p;
}

/** Draws one stroke on a context already scaled to pad units. `which` picks the colour column of INKS. */
export function drawStroke(g: CanvasRenderingContext2D, s: Stroke, which: 1 | 2 | 3, live = false) {
  g.save();
  if (s.t === 'hi') {
    g.globalAlpha = which === 3 ? 0.4 : 0.35;
    g.globalCompositeOperation = which === 2 ? 'screen' : 'multiply';
    g.strokeStyle = HIGHLIGHTS[s.c]?.[1] ?? HIGHLIGHTS[0][1];
    g.lineWidth = s.s * 4;
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.stroke(pathOf(s, live));
  } else if (s.t === 'path') {
    g.strokeStyle = (INKS[s.c] ?? INKS[0])[which];
    g.lineWidth = s.s * 1.3;
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.stroke(pathOf(s, live));
  } else if (SHAPES.includes(s.t)) {
    g.strokeStyle = (INKS[s.c] ?? INKS[0])[which];
    g.lineWidth = s.s * 1.3;
    g.lineCap = 'round'; g.lineJoin = 'round';
    const n = s.p.length;
    const [ax, ay, bx, by] = [s.p[0], s.p[1], s.p[n - 3], s.p[n - 2]];
    g.beginPath();
    if (s.t === 'rect') g.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
    else if (s.t === 'ellipse') g.ellipse((ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2, 0, 0, Math.PI * 2);
    else {
      g.moveTo(ax, ay); g.lineTo(bx, by);
      if (s.t === 'arrow') {
        const a = Math.atan2(by - ay, bx - ax), L = Math.min(18 + s.s * 2, Math.hypot(bx - ax, by - ay) * 0.4);
        g.moveTo(bx - L * Math.cos(a - 0.45), by - L * Math.sin(a - 0.45)); g.lineTo(bx, by);
        g.lineTo(bx - L * Math.cos(a + 0.45), by - L * Math.sin(a + 0.45));
      }
    }
    g.stroke();
  } else {
    g.fillStyle = (INKS[s.c] ?? INKS[0])[which];
    g.fill(pathOf(s, live));
  }
  g.restore();
}

/** Faint ruling for squared or lined paper (pad units). */
export function drawPaper(g: CanvasRenderingContext2D, bg: Paper | undefined, h: number, color: string, from = 0) {
  if (!bg || bg === 'plain') return;
  const step = bg === 'squared' ? 25 : 50;
  g.save();
  g.strokeStyle = color;
  g.lineWidth = 1;
  g.beginPath();
  for (let y = from + step; y < h; y += step) { g.moveTo(0, y); g.lineTo(W, y); }
  if (bg === 'squared') for (let x = step; x < W; x += step) { g.moveTo(x, from); g.lineTo(x, h); }
  g.stroke();
  g.restore();
}

/** Distance from point (x, y) to the segment a–b. */
function segDist(x: number, y: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

/** Does the eraser at (x, y) with radius r touch this stroke? */
export function touches(s: Stroke, x: number, y: number, r: number): boolean {
  const reach = r + (s.t === 'hi' ? s.s * 2 : s.s);
  const p = s.p;
  if (p.length === 3) return Math.hypot(x - p[0], y - p[1]) <= reach;
  if (SHAPES.includes(s.t)) {
    const [ax, ay, bx, by] = [p[0], p[1], p[p.length - 3], p[p.length - 2]];
    if (s.t === 'line' || s.t === 'arrow') return segDist(x, y, ax, ay, bx, by) <= reach;
    const [l, r2, t, b] = [Math.min(ax, bx), Math.max(ax, bx), Math.min(ay, by), Math.max(ay, by)];
    if (s.t === 'rect') return [[l, t, r2, t], [r2, t, r2, b], [r2, b, l, b], [l, b, l, t]].some(([a1, a2, b1, b2]) => segDist(x, y, a1, a2, b1, b2) <= reach);
    const rx = (r2 - l) / 2 || 1, ry = (b - t) / 2 || 1;
    const d = Math.hypot((x - (l + rx)) / rx, (y - (t + ry)) / ry);
    return Math.abs(d - 1) * Math.min(rx, ry) <= reach;
  }
  for (let i = 3; i < p.length; i += 3) if (segDist(x, y, p[i - 3], p[i - 2], p[i], p[i + 1]) <= reach) return true;
  return false;
}

/** Is the point inside the polygon (x, y pairs)? For the lasso. */
export function inside(x: number, y: number, poly: number[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [poly[i], poly[i + 1], poly[j], poly[j + 1]];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** The lasso takes a stroke when most of its points are inside the loop. */
export function lassoed(s: Stroke, poly: number[]): boolean {
  let n = 0, k = 0;
  for (let i = 0; i < s.p.length; i += 3, n++) if (inside(s.p[i], s.p[i + 1], poly)) k++;
  return n > 0 && k / n >= 0.6;
}

/** Bounding box of some strokes: [left, top, right, bottom] in pad units. */
export function bounds(strokes: Stroke[]): [number, number, number, number] {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const s of strokes) {
    const pad = s.t === 'hi' ? s.s * 2 : s.s;
    for (let i = 0; i < s.p.length; i += 3) {
      l = Math.min(l, s.p[i] - pad); r = Math.max(r, s.p[i] + pad);
      t = Math.min(t, s.p[i + 1] - pad); b = Math.max(b, s.p[i + 1] + pad);
    }
  }
  return [l, t, r, b];
}

/** One stroke's bounds, kept (strokes never change): lets the pad skip strokes outside the part it is drawing. */
const boxes = new WeakMap<Stroke, [number, number, number, number]>();
export function strokeBox(s: Stroke): [number, number, number, number] {
  let b = boxes.get(s);
  if (!b) {
    const [l, t, r, bt] = bounds([s]);
    const k = s.s * 2 + 30;   // room for a pen's width and an arrow's head
    boxes.set(s, (b = [l - k, t - k, r + k, bt + k]));
  }
  return b;
}

/** How far down the ink goes (pad units), to trim empty space from the picture sent for marking. */
export function inkBottom(ink: Ink): number {
  let b = 0;
  for (const s of ink.strokes) for (let i = 1; i < s.p.length; i += 3) b = Math.max(b, s.p[i] + s.s * 4);
  return b;
}

export interface BgCrop { src: string; w: number; h: number }

/** The heights of the question's crops when drawn across the pad (pad units). */
export const cropHeights = (crops: BgCrop[]) => crops.map((c) => (W * c.h) / c.w);

/** A picture of the student's handwriting for Kernel: dark ink on white, on top of the question's crops when they
    wrote on the question. Empty space under the working is cut off. Null when there's no ink. */
export async function inkPicture(ink: Ink, crops: BgCrop[] = []): Promise<Blob | null> {
  if (!ink.strokes.length) return null;
  const over = ink.over && crops.length;
  const hs = over ? cropHeights(crops) : [];
  const top = hs.reduce((a, b) => a + b, 0);
  const h = Math.min(ink.h, Math.max(top, inkBottom(ink)) + 30);
  const k = 1;   // 1000 px wide is plenty for handwriting, and keeps the student's allowance
  const c = document.createElement('canvas');
  c.width = W * k; c.height = Math.max(60, Math.round(h * k));
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.scale(k, k);
  if (over) {
    const load = (src: string) => new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src;
    });
    try {
      const imgs = await Promise.all(crops.map((x) => load(x.src)));
      let y = 0;
      imgs.forEach((im, i) => { g.drawImage(im, 0, y, W, hs[i]); y += hs[i]; });
    } catch { /* the crops are also sent on their own; the ink still makes sense */ }
  }
  drawPaper(g, ink.bg, h, '#d6dae3', over ? top : 0);
  for (const s of ink.strokes) drawStroke(g, s, 3);
  return await new Promise<Blob | null>((r) => c.toBlob((b) => r(b), 'image/jpeg', 0.88));
}

/* ---------- the area eraser: rubs out just the ink under it, splitting strokes ---------- */

/** A shape as polylines (x, y, pressure triples), so it can be cut like any other stroke. */
function shapeRuns(s: Stroke): number[][] {
  const n = s.p.length;
  const [ax, ay, bx, by] = [s.p[0], s.p[1], s.p[n - 3], s.p[n - 2]];
  const P = (pts: number[][]) => pts.flatMap(([x, y]) => [x, y, 50]);
  if (s.t === 'line') return [P([[ax, ay], [bx, by]])];
  if (s.t === 'arrow') {
    const a = Math.atan2(by - ay, bx - ax), L = Math.min(18 + s.s * 2, Math.hypot(bx - ax, by - ay) * 0.4);
    return [P([[ax, ay], [bx, by]]), P([[bx - L * Math.cos(a - 0.45), by - L * Math.sin(a - 0.45)], [bx, by], [bx - L * Math.cos(a + 0.45), by - L * Math.sin(a + 0.45)]])];
  }
  if (s.t === 'rect') return [P([[ax, ay], [bx, ay], [bx, by], [ax, by], [ax, ay]])];
  const cx = (ax + bx) / 2, cy = (ay + by) / 2, rx = Math.abs(bx - ax) / 2, ry = Math.abs(by - ay) / 2;
  return [P(Array.from({ length: 73 }, (_, i) => [cx + rx * Math.cos((i / 72) * 2 * Math.PI), cy + ry * Math.sin((i / 72) * 2 * Math.PI)]))];
}

/** Adds points so none are more than `gap` apart (pressure interpolated), so a cut lands where the eraser was. */
function densify(p: number[], gap: number): number[] {
  const out = [p[0], p[1], p[2]];
  for (let i = 3; i < p.length; i += 3) {
    const [x0, y0, z0, x1, y1, z1] = [p[i - 3], p[i - 2], p[i - 1], p[i], p[i + 1], p[i + 2]];
    const k = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / gap);
    for (let j = 1; j <= k; j++) out.push(Math.round(x0 + ((x1 - x0) * j) / k), Math.round(y0 + ((y1 - y0) * j) / k), Math.round(z0 + ((z1 - z0) * j) / k));
  }
  return out;
}

/** Rubs out the ink within `r` of the eraser's path (x, y pairs). Strokes it crosses are split into the pieces
    that remain; untouched strokes are kept as they are. Returns null when nothing was under the eraser. */
export function eraseArea(strokes: Stroke[], path: number[], r: number): Stroke[] | null {
  let l = Infinity, t = Infinity, rr = -Infinity, b = -Infinity;
  for (let i = 0; i < path.length; i += 2) { l = Math.min(l, path[i]); rr = Math.max(rr, path[i]); t = Math.min(t, path[i + 1]); b = Math.max(b, path[i + 1]); }
  const near = (x: number, y: number) => { for (let i = 0; i < path.length; i += 2) if (Math.hypot(x - path[i], y - path[i + 1]) <= r) return true; return false; };
  let changed = false;
  const out: Stroke[] = [];
  for (const s of strokes) {
    const [sl, st, sr, sb] = strokeBox(s);
    if (sl > rr + r || sr < l - r || st > b + r || sb < t - r) { out.push(s); continue; }
    const shape = SHAPES.includes(s.t);
    const runs = shape ? shapeRuns(s) : [s.p];
    // a quick check on the original before densifying
    let hit = false;
    for (const run of runs) { const d = densify(run, 4); for (let i = 0; i < d.length && !hit; i += 3) hit = near(d[i], d[i + 1]); if (hit) break; }
    if (!hit) { out.push(s); continue; }
    changed = true;
    const base: Omit<Stroke, 'p'> = { t: shape ? 'path' : s.t, c: s.c, s: s.s, ...(s.sim ? { sim: s.sim } : {}) };
    for (const run of runs) {
      const d = densify(run, 3);
      let piece: number[] = [];
      const flush = () => { if (piece.length >= 6) out.push({ ...base, p: piece }); piece = []; };
      for (let i = 0; i < d.length; i += 3) {
        if (near(d[i], d[i + 1])) flush(); else piece.push(d[i], d[i + 1], d[i + 2]);
      }
      flush();
    }
  }
  return changed ? out : null;
}
