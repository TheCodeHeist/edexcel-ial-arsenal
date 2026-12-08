<script lang="ts">
  /* A rough-work pad for past-paper answers: a sheet of paper as wide as the card that grows as the student writes,
     with pressure ink (perfect-freehand), highlighter, straight lines, arrows, boxes, circles, an area or stroke eraser and a lasso to
     move or delete working, undo/redo, plain/squared/lined paper, and "write on the question" (the question's own
     crops under the ink, for sketching on its graph or labelling its diagram).
     Focus mode takes the whole screen for long working, with the question pinned above the sheet.
     With a stylus, fingers scroll instead of drawing (palm rejection); that switches on by itself once a pen is seen.

     The drawing lives in `doc`, a plain object in pad units (see ink.ts); every finished change is handed to
     `onchange` as a fresh copy to be saved. The parent remounts the pad to load different ink. */
  import { onMount, tick } from 'svelte';
  import {
    W, INKS, HIGHLIGHTS, SIZES, SHAPES, blank, bounds, cropHeights, drawPaper, drawStroke, eraseArea, inkBottom, lassoed, touches,
    type BgCrop, type Ink, type InkTool, type Paper, type Stroke,
  } from '../../lib/papers/ink';
  import { inkPrefs, loadInkPrefs, setInkPrefs, type PadTool } from '../../lib/papers/solve.svelte';

  let { ink, over = [], refs = [], label, height = 420, startOver = false, onchange }: {
    ink?: Ink; over?: BgCrop[]; refs?: string[]; label: string; height?: number; startOver?: boolean;
    onchange: (ink: Ink) => void;
  } = $props();

  const MAX_H = 9000, GROW = 320;

  // svelte-ignore state_referenced_locally
  const doc: Ink = ink ? { ...ink, strokes: [...ink.strokes] } : blank(height, 'plain', startOver && over.length > 0);
  // writing on the question: the sheet is at least the question's height plus room to write under it
  // svelte-ignore state_referenced_locally
  if (doc.over && over.length) doc.h = Math.max(doc.h, cropHeights(over).reduce((a, b) => a + b, 0) + 260);
  let past: Stroke[][] = [], future: Stroke[][] = [];
  let canUndo = $state(false), canRedo = $state(false);

  let focus = $state(false);
  let showRef = $state(true);
  let shapesOpen = $state(false);
  let eraserOpen = $state(false);
  let toast = $state('');
  let selection = $state<number[]>([]);

  let wrap: HTMLDivElement | undefined = $state();
  let sheet: HTMLDivElement | undefined = $state();
  let base: HTMLCanvasElement | undefined = $state();
  let live: HTMLCanvasElement | undefined = $state();
  let cssW = $state(0);
  const scale = $derived(cssW / W);

  const overH = $derived(cropHeights(over).reduce((a, b) => a + b, 0));
  const isOver = () => !!doc.over && over.length > 0;
  let docH = $state(doc.h);
  // svelte-ignore state_referenced_locally
  let docOver = $state(!!doc.over && over.length > 0);
  let docBg = $state<Paper>(doc.bg ?? 'plain');
  let count = $state(doc.strokes.length);
  function sync() {
    docH = doc.h; docOver = isOver(); docBg = doc.bg ?? 'plain'; count = doc.strokes.length;
    canUndo = past.length > 0; canRedo = future.length > 0;
  }

  const dark = () => document.documentElement.dataset.mode === 'dark';
  const which = (): 1 | 2 => (dark() ? 2 : 1);

  /* ---------- drawing ---------- */

  function size(c: HTMLCanvasElement) {
    const h = doc.h * scale;
    const dpr = Math.min(devicePixelRatio || 1, Math.sqrt(16e6 / Math.max(1, cssW * h)), 3);
    const pw = Math.round(cssW * dpr), ph = Math.round(h * dpr);
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
    const g = c.getContext('2d')!;
    g.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    return g;
  }

  let hidden = new Set<number>();   // strokes being moved: drawn on the live layer instead
  function redraw() {
    if (!base || !cssW) return;
    const g = size(base);
    g.clearRect(0, 0, W, doc.h);
    drawPaper(g, doc.bg, doc.h, dark() ? '#363d4c' : '#dde1ea', isOver() ? overH : 0);
    const w = which();
    doc.strokes.forEach((s, i) => { if (!hidden.has(i)) drawStroke(g, s, w); });
    drawLive();
  }

  /* the live layer: the stroke being drawn, the lasso, the selection */
  let cur: Stroke | null = null;
  let ring: [number, number, number] | null = null;   // the area eraser, while rubbing
  let lasso: number[] = [];
  let shift = [0, 0];
  let frame = 0;
  function drawLive() {
    if (!live || !cssW) return;
    const g = size(live);
    g.clearRect(0, 0, W, doc.h);
    const w = which();
    if (cur) drawStroke(g, cur, w, true);
    if (ring) {
      g.save(); g.lineWidth = 1.5; g.strokeStyle = dark() ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.55)';
      g.fillStyle = dark() ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.05)';
      g.beginPath(); g.arc(ring[0], ring[1], ring[2], 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
    }
    if (lasso.length > 2) {
      g.save(); g.setLineDash([8, 6]); g.lineWidth = 2; g.strokeStyle = dark() ? '#9fb7ff' : '#3a62d8';
      g.beginPath(); g.moveTo(lasso[0], lasso[1]); for (let i = 2; i < lasso.length; i += 2) g.lineTo(lasso[i], lasso[i + 1]);
      g.closePath(); g.stroke(); g.restore();
    }
    if (selection.length) {
      const sel = selection.map((i) => doc.strokes[i]).filter(Boolean);
      g.save(); g.translate(shift[0], shift[1]);
      if (hidden.size) for (const s of sel) drawStroke(g, s, w);
      const [l, t, r, b] = bounds(sel);
      g.setLineDash([6, 5]); g.lineWidth = 1.5; g.strokeStyle = dark() ? '#9fb7ff' : '#3a62d8';
      g.strokeRect(l - 6, t - 6, r - l + 12, b - t + 12);
      g.restore();
    }
  }
  const liveSoon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; drawLive(); }); };

  /* ---------- changes ---------- */

  function change(next: Stroke[]) {
    past.push(doc.strokes); if (past.length > 120) past.shift();
    future = [];
    doc.strokes = next;
    commit();
  }
  function commit() {
    grow();
    sync();
    redraw();
    onchange({ ...doc, strokes: [...doc.strokes] });
  }
  function grow() {
    const need = inkBottom(doc) + 160;
    if (need > doc.h && doc.h < MAX_H) doc.h = Math.min(MAX_H, Math.max(need, doc.h + GROW));
  }
  function undo() {
    if (!past.length) return;
    future.push(doc.strokes); doc.strokes = past.pop()!; selection = []; commit();
  }
  function redo() {
    if (!future.length) return;
    past.push(doc.strokes); doc.strokes = future.pop()!; selection = []; commit();
  }
  function moreSpace() { doc.h = Math.min(MAX_H, doc.h + GROW); sync(); redraw(); onchange({ ...doc, strokes: [...doc.strokes] }); }
  function clearAll() {
    if (!doc.strokes.length || !confirm('Clear everything on this pad? (You can undo.)')) return;
    selection = [];
    change([]);
  }
  function deleteSelection() {
    if (!selection.length) return;
    const drop = new Set(selection);
    selection = [];
    change(doc.strokes.filter((_, i) => !drop.has(i)));
  }
  function cyclePaper() {
    const order: Paper[] = ['plain', 'squared', 'lined'];
    doc.bg = order[(order.indexOf(doc.bg ?? 'plain') + 1) % order.length];
    commit();
  }
  /* Writing on the question puts its crops at the top of the sheet; working already there moves down with them
     (and back up when it's turned off), so nothing ends up on top of the question by accident. */
  function toggleOver() {
    const on = !isOver();
    const dy = on ? overH : -overH;
    let strokes = doc.strokes;
    if (!on) {
      const onQ = strokes.filter((s) => { for (let i = 1; i < s.p.length; i += 3) if (s.p[i] >= overH) return false; return true; });
      if (onQ.length && !confirm('Remove what you drew on the question? (You can undo.)')) return;
      strokes = strokes.filter((s) => !onQ.includes(s));
    }
    past.push(doc.strokes); future = [];
    doc.strokes = strokes.map((s) => ({ ...s, p: s.p.map((v, i) => (i % 3 === 1 ? v + dy : v)) }));
    doc.over = on;
    doc.h = Math.max(on ? overH + 300 : height, doc.h + dy);
    selection = [];
    commit();
  }

  /* ---------- pointer ---------- */

  type Gesture = 'draw' | 'shape' | 'erase' | 'lasso' | 'move' | 'scroll' | null;
  let gesture: Gesture = null;
  let pid = -1;
  let erased = false;
  let before: Stroke[] = [];
  let moveFrom = [0, 0];
  let lastY = 0;
  const touches_ = new Set<number>();

  function at(e: PointerEvent): [number, number] {
    const r = live!.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) / scale), Math.round((e.clientY - r.top) / scale)];
  }
  const pressure = (e: PointerEvent) => Math.round((e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5) * 100);
  const scroller = () => (focus ? wrap!.querySelector<HTMLElement>('.ip-scroll') : null);

  function capture(e: PointerEvent) { try { live!.setPointerCapture(e.pointerId); } catch { /* not an active pointer */ } }

  function down(e: PointerEvent) {
    if (e.pointerType === 'touch') touches_.add(e.pointerId);
    if (e.pointerType === 'pen' && !inkPrefs.penSeen) {
      setInkPrefs({ penSeen: true, penOnly: true });
      say('Pen found: your fingers now scroll, only the pen writes.');
    }
    // palm rejection: with a pen, fingers (and a resting palm) scroll the page or the focus sheet, never draw
    if (e.pointerType === 'touch' && inkPrefs.penOnly) {
      if (gesture) return;
      gesture = 'scroll'; pid = e.pointerId; lastY = e.clientY;
      capture(e);
      return;
    }
    // a second finger while drawing with a finger: it was a pinch or a scroll, not writing
    if (e.pointerType === 'touch' && touches_.size > 1) { cancel(); return; }
    // the pen always wins over a palm that landed first
    if (gesture === 'scroll' && e.pointerType === 'pen') { gesture = null; pid = -1; }
    if (gesture) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    shapesOpen = false; eraserOpen = false;
    capture(e);
    pid = e.pointerId;
    const [x, y] = at(e);
    const eraserEnd = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0);
    const tool: PadTool = eraserEnd ? 'erase' : inkPrefs.tool;

    if (tool === 'lasso') {
      if (selection.length) {
        const [l, t, r, b] = bounds(selection.map((i) => doc.strokes[i]));
        if (x >= l - 12 && x <= r + 12 && y >= t - 12 && y <= b + 12) {
          gesture = 'move'; moveFrom = [x, y]; shift = [0, 0]; hidden = new Set(selection); redraw(); return;
        }
      }
      selection = []; gesture = 'lasso'; lasso = [x, y]; liveSoon(); return;
    }
    selection = [];
    if (tool === 'erase') { gesture = 'erase'; erased = false; before = doc.strokes; lastErase = null; eraseAt(x, y); return; }
    const sim = e.pointerType === 'pen' ? undefined : (1 as const);
    if (SHAPES.includes(tool as InkTool)) {
      gesture = 'shape';
      cur = { t: tool as InkTool, c: inkPrefs.color, s: SIZES[inkPrefs.size] ?? 5, p: [x, y, 50, x, y, 50] };
    } else {
      gesture = 'draw';
      cur = tool === 'hi'
        ? { t: 'hi', c: inkPrefs.hi, s: SIZES[inkPrefs.size] ?? 5, p: [x, y, 50] }
        : { t: 'pen', c: inkPrefs.color, s: SIZES[inkPrefs.size] ?? 5, p: [x, y, pressure(e)], ...(sim ? { sim } : {}) };
    }
    liveSoon();
  }

  function move(e: PointerEvent) {
    if (e.pointerId !== pid || !gesture) return;
    if (gesture === 'scroll') {
      const dy = lastY - e.clientY; lastY = e.clientY;
      const s = scroller();
      if (s) s.scrollTop += dy; else window.scrollBy(0, dy);
      return;
    }
    e.preventDefault();
    const evs = gesture === 'draw' && typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) {
      const [x, y] = at(ev);
      if (gesture === 'draw' && cur) {
        const n = cur.p.length;
        if (Math.abs(cur.p[n - 3] - x) + Math.abs(cur.p[n - 2] - y) >= 1) cur.p.push(x, y, pressure(ev));
      } else if (gesture === 'shape' && cur) {
        let [ex, ey] = [x, y];
        if (e.shiftKey && (cur.t === 'line' || cur.t === 'arrow')) {   // shift: snap to 15° steps
          const a = Math.round(Math.atan2(y - cur.p[1], x - cur.p[0]) / (Math.PI / 12)) * (Math.PI / 12);
          const L = Math.hypot(x - cur.p[0], y - cur.p[1]);
          [ex, ey] = [Math.round(cur.p[0] + L * Math.cos(a)), Math.round(cur.p[1] + L * Math.sin(a))];
        }
        cur.p[3] = ex; cur.p[4] = ey;
      } else if (gesture === 'erase') eraseAt(x, y);
      else if (gesture === 'lasso') lasso.push(x, y);
      else if (gesture === 'move') shift = [x - moveFrom[0], y - moveFrom[1]];
    }
    liveSoon();
  }

  function up(e: PointerEvent) {
    touches_.delete(e.pointerId);
    if (e.pointerId !== pid || !gesture) return;
    const g = gesture;
    gesture = null; pid = -1;
    if (g === 'scroll') return;
    if ((g === 'draw' || g === 'shape') && cur) {
      const s = cur; cur = null;
      const n = s.p.length;
      const tiny = g === 'shape' && Math.hypot(s.p[n - 3] - s.p[0], s.p[n - 2] - s.p[1]) < 4;
      if (!tiny) change([...doc.strokes, s]); else drawLive();
    } else if (g === 'erase') {
      ring = null;
      if (erased) { past.push(before); if (past.length > 120) past.shift(); future = []; commit(); } else drawLive();
    } else if (g === 'lasso') {
      const poly = lasso; lasso = [];
      selection = poly.length >= 6 ? doc.strokes.map((s, i) => (lassoed(s, poly) ? i : -1)).filter((i) => i >= 0) : [];
      drawLive();
    } else if (g === 'move') {
      const [dx, dy] = shift;
      hidden = new Set(); shift = [0, 0];
      if (Math.abs(dx) + Math.abs(dy) > 1) {
        const sel = new Set(selection);
        change(doc.strokes.map((s, i) => (sel.has(i) ? { ...s, p: s.p.map((v, k) => Math.round(v + (k % 3 === 0 ? dx : k % 3 === 1 ? dy : 0))) } : s)));
      } else redraw();
    }
  }

  function cancel() {
    if (gesture === 'erase' && erased) { doc.strokes = before; redraw(); }
    gesture = null; pid = -1; cur = null; lasso = []; ring = null; hidden = new Set(); shift = [0, 0];
    drawLive();
  }

  /* Two erasers. Stroke: anything it touches goes, whole. Area: only the ink under it, like a real rubber, splitting
     strokes it cuts through (ink.ts eraseArea). Both sweep the whole path between two pointer events (a quick
     swipe reports few of them). The pen-size dots set the area eraser's size. */
  const AREA_R = [10, 20, 36];
  let lastErase: [number, number] | null = null;
  function eraseAt(x: number, y: number) {
    const area = inkPrefs.eraser === 'area';
    const r = area ? (AREA_R[inkPrefs.size] ?? 20) : 10 + (SIZES[inkPrefs.size] ?? 5) * 1.5;
    const [px, py] = lastErase ?? [x, y];
    lastErase = [x, y];
    const n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / (r / 2)));
    if (area) {
      ring = [x, y, r];
      const path: number[] = [];
      for (let k = 0; k <= n; k++) path.push(px + ((x - px) * k) / n, py + ((y - py) * k) / n);
      const next = eraseArea(doc.strokes, path, r);
      if (next) { doc.strokes = next; erased = true; redraw(); } else liveSoon();
      return;
    }
    const hit = (s: Stroke) => { for (let k = 1; k <= n; k++) if (touches(s, px + ((x - px) * k) / n, py + ((y - py) * k) / n, r)) return true; return false; };
    const keep = doc.strokes.filter((s) => !hit(s));
    if (keep.length !== doc.strokes.length) { doc.strokes = keep; erased = true; redraw(); }
  }

  /* ---------- toolbar ---------- */

  function pick(tool: PadTool) {
    setInkPrefs({ tool });
    if (tool !== 'lasso' && selection.length) { selection = []; drawLive(); }
  }
  const shapeTool = $derived(SHAPES.includes(inkPrefs.tool as InkTool) ? inkPrefs.tool : 'line');

  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function say(t: string) { toast = t; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast = ''), 3500); }

  function keys(e: KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && selection.length) { e.preventDefault(); deleteSelection(); }
    else if (e.key === 'Escape') {
      if (selection.length) { selection = []; drawLive(); } else if (focus) setFocus(false);
    }
  }

  /* Focus mode: the pad moves to <body> (cards are glass panels, and a backdrop filter would trap a fixed child). */
  let anchor: Comment | null = null;
  async function setFocus(on: boolean) {
    if (!wrap || on === focus) return;
    if (on) {
      anchor = document.createComment('ink-pad');
      wrap.before(anchor);
      document.body.append(wrap);
      document.documentElement.classList.add('ip-locked');
    } else {
      anchor?.replaceWith(wrap);
      anchor = null;
      document.documentElement.classList.remove('ip-locked');
    }
    focus = on;
    await tick();
    if (on) wrap.focus(); else wrap.scrollIntoView({ block: 'nearest' });
  }

  onMount(() => {
    loadInkPrefs();
    sync();
    const ro = new ResizeObserver(() => { cssW = sheet?.clientWidth ?? 0; redraw(); });
    if (sheet) ro.observe(sheet);
    const mo = new MutationObserver(() => redraw());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'data-palette'] });
    return () => {
      ro.disconnect(); mo.disconnect(); cancelAnimationFrame(frame);
      if (focus) { anchor?.remove(); wrap?.remove(); document.documentElement.classList.remove('ip-locked'); }
    };
  });

  $effect(() => { void scale; void docH; redraw(); });

  const ICON: Record<string, string> = {
    pen: 'M4 20l4-1 11-11-3-3L5 16l-1 4zM14 6l3 3',
    hi: 'M9 15l-3 3h5l1-1M9 15l7-11 4 3-7 11-4-3zM4 21h16',
    line: 'M5 19L19 5',
    arrow: 'M5 19L19 5M10 5h9v9',
    rect: 'M4 6h16v12H4z',
    ellipse: 'M12 6c4.4 0 8 2.7 8 6s-3.6 6-8 6-8-2.7-8-6 3.6-6 8-6z',
    erase: 'M16 3l5 5-11 11H5l-2-2 13-14zM9 9l6 6M10 19h11',
    eraseStroke: 'M3 14c2.5-5 5 3 7.5-2s5 3 7.5-2M5 20L19 6',
    lasso: 'M12 4c5 0 8 2.5 8 5.5S16.5 15 12 15s-8-2.5-8-5.5S7 4 12 4zM7 14c-1 2 0 4 2 4s2 2 0 3',
    undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3',
    redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3',
    focus: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
    done: 'M5 12l5 5L20 7',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    paper: 'M5 3h14v18H5zM5 9h14M5 15h14M11 3v18',
    q: 'M4 5h16v14H4zM8 15l3-4 2 2 3-4',
    hand: 'M8 13V5a1.5 1.5 0 013 0v6M11 11V4a1.5 1.5 0 013 0v7M14 11V6a1.5 1.5 0 013 0v8a6 6 0 01-6 6h-1a6 6 0 01-5-3l-2-4a1.5 1.5 0 012.5-1.5L8 13',
  };
  const NAMES: Record<string, string> = { pen: 'Pen', hi: 'Highlighter', line: 'Straight line', arrow: 'Arrow', rect: 'Box', ellipse: 'Circle', erase: 'Eraser', lasso: 'Lasso: select to move or delete' };
  const ERASERS = { area: 'Area eraser: rubs out only what it touches', stroke: 'Stroke eraser: removes whole strokes' } as const;
  const PAPER_NAME: Record<Paper, string> = { plain: 'Plain', squared: 'Squared', lined: 'Lined' };
</script>

{#snippet icon(d: string)}
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path {d} /></svg>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="ip" class:focus bind:this={wrap} tabindex="-1" onkeydown={keys} role="group" aria-label={`Working for ${label}`}>
  <div class="ip-bar" role="toolbar" aria-label="Pen tools">
    <div class="ip-group">
      {#each ['pen', 'hi'] as t (t)}
        <button type="button" class="ip-btn" aria-pressed={inkPrefs.tool === t} title={NAMES[t]} aria-label={NAMES[t]} onclick={() => pick(t as PadTool)}>{@render icon(ICON[t])}</button>
      {/each}
      <span class="ip-shapes">
        <button type="button" class="ip-btn" aria-pressed={SHAPES.includes(inkPrefs.tool as InkTool)} title={`${NAMES[shapeTool]} (press again for more shapes)`}
          aria-label={NAMES[shapeTool]} aria-haspopup="true" aria-expanded={shapesOpen}
          onclick={() => { if (SHAPES.includes(inkPrefs.tool as InkTool)) shapesOpen = !shapesOpen; else pick(shapeTool); }}>
          {@render icon(ICON[shapeTool])}<span class="ip-more" aria-hidden="true">▾</span></button>
        {#if shapesOpen}
          <span class="ip-menu" role="menu">
            {#each SHAPES as t (t)}
              <button type="button" role="menuitemradio" aria-checked={inkPrefs.tool === t} class="ip-btn" title={NAMES[t]} aria-label={NAMES[t]}
                onclick={() => { pick(t as PadTool); shapesOpen = false; }}>{@render icon(ICON[t])}</button>
            {/each}
          </span>
        {/if}
      </span>
      <span class="ip-shapes">
        <button type="button" class="ip-btn" aria-pressed={inkPrefs.tool === 'erase'} title={`${ERASERS[inkPrefs.eraser]} (press again to switch eraser)`}
          aria-label={ERASERS[inkPrefs.eraser]} aria-haspopup="true" aria-expanded={eraserOpen}
          onclick={() => { if (inkPrefs.tool === 'erase') eraserOpen = !eraserOpen; else pick('erase'); }}>
          {@render icon(inkPrefs.eraser === 'area' ? ICON.erase : ICON.eraseStroke)}<span class="ip-more" aria-hidden="true">▾</span></button>
        {#if eraserOpen}
          <span class="ip-menu" role="menu">
            {#each ['area', 'stroke'] as const as m (m)}
              <button type="button" role="menuitemradio" aria-checked={inkPrefs.eraser === m} class="ip-btn" title={ERASERS[m]} aria-label={ERASERS[m]}
                onclick={() => { setInkPrefs({ eraser: m }); eraserOpen = false; say(m === 'area' ? 'Area eraser: rubs out only what it touches.' : 'Stroke eraser: removes whole strokes.'); }}>
                {@render icon(m === 'area' ? ICON.erase : ICON.eraseStroke)}</button>
            {/each}
          </span>
        {/if}
      </span>
      <button type="button" class="ip-btn" aria-pressed={inkPrefs.tool === 'lasso'} title={NAMES.lasso} aria-label={NAMES.lasso} onclick={() => pick('lasso')}>{@render icon(ICON.lasso)}</button>
    </div>

    <div class="ip-group">
      {#if inkPrefs.tool === 'hi'}
        {#each HIGHLIGHTS as [name, c], i (name)}
          <button type="button" class="ip-dot" style:--c={c} aria-pressed={inkPrefs.hi === i} title={name} aria-label={`${name} highlighter`} onclick={() => setInkPrefs({ hi: i })}></button>
        {/each}
      {:else}
        {#each INKS as [name, light, darkC], i (name)}
          <button type="button" class="ip-dot" style:--c={light} style:--cd={darkC} aria-pressed={inkPrefs.color === i} title={name} aria-label={`${name} ink`} onclick={() => setInkPrefs({ color: i })}></button>
        {/each}
      {/if}
      <span class="ip-sep"></span>
      {#each SIZES as s, i (s)}
        <button type="button" class="ip-size" aria-pressed={inkPrefs.size === i} title={['Fine', 'Medium', 'Bold'][i]} aria-label={`${['Fine', 'Medium', 'Bold'][i]} pen`} onclick={() => setInkPrefs({ size: i })}><i style:--s={`${3 + i * 3}px`}></i></button>
      {/each}
    </div>

    <div class="ip-group">
      <button type="button" class="ip-btn" disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" onclick={undo}>{@render icon(ICON.undo)}</button>
      <button type="button" class="ip-btn" disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo" onclick={redo}>{@render icon(ICON.redo)}</button>
    </div>

    <div class="ip-group ip-end">
      {#if selection.length}
        <button type="button" class="ip-btn wide" onclick={deleteSelection} aria-label="Delete selection">{@render icon(ICON.trash)}<span class="ip-lbl">Delete selection</span></button>
      {/if}
      <button type="button" class="ip-btn wide" title="Paper: plain, squared or lined" onclick={cyclePaper} aria-label={`Paper: ${PAPER_NAME[docBg]}`}>{@render icon(ICON.paper)}<span class="ip-lbl">{PAPER_NAME[docBg]}</span></button>
      {#if over.length}
        <button type="button" class="ip-btn wide" aria-pressed={docOver} title="Write on the question itself: its graph or diagram goes under your ink" onclick={toggleOver} aria-label="Write on the question">{@render icon(ICON.q)}<span class="ip-lbl">On question</span></button>
      {/if}
      <button type="button" class="ip-btn" aria-pressed={inkPrefs.penOnly} title={inkPrefs.penOnly ? 'Pen only: fingers scroll (palm rejection). Tap to let fingers draw.' : 'Fingers draw. Tap for pen only (palm rejection).'}
        aria-label="Pen only (palm rejection)" onclick={() => { setInkPrefs({ penOnly: !inkPrefs.penOnly }); say(inkPrefs.penOnly ? 'Pen only: fingers scroll.' : 'Fingers draw again.'); }}>{@render icon(ICON.hand)}</button>
      <button type="button" class="ip-btn" disabled={!count} title="Clear the pad" aria-label="Clear the pad" onclick={clearAll}>{@render icon(ICON.trash)}</button>
      <button type="button" class="ip-btn wide" class:primary={focus} onclick={() => setFocus(!focus)} title={focus ? 'Back to the paper (Esc)' : 'Full screen, for long working'}>
        {@render icon(focus ? ICON.done : ICON.focus)}<span class:ip-lbl={!focus}>{focus ? 'Done' : 'Focus'}</span></button>
    </div>
  </div>

  <div class="ip-scroll">
    {#if focus && !docOver && refs.length}
      <details class="ip-ref" bind:open={showRef}>
        <summary>Question</summary>
        {#each refs as src (src)}<img class="crop" {src} alt="" loading="lazy" />{/each}
      </details>
    {/if}
    <div class="ip-sheet" bind:this={sheet} style:height={`${docH * scale}px`}>
      {#if docOver}
        <div class="ip-under" aria-hidden="true">
          {#each over as c (c.src)}<img class="crop" src={c.src} alt="" style:height={`${(W * c.h / c.w) * scale}px`} />{/each}
        </div>
      {/if}
      <canvas class="ip-base" bind:this={base} aria-hidden="true"></canvas>
      <canvas class="ip-live" bind:this={live} aria-label={`Handwriting area for ${label}`}
        onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={(e) => { touches_.delete(e.pointerId); if (e.pointerId === pid) cancel(); }}
        oncontextmenu={(e) => e.preventDefault()}></canvas>
    </div>
    <button type="button" class="ip-grow" onclick={moreSpace} disabled={docH >= MAX_H}>+ More space</button>
  </div>
  {#if toast}<p class="ip-toast" role="status">{toast}</p>{/if}
</div>

<style>
  .ip { position: relative; display: flex; flex-direction: column; gap: 6px; outline: none; }
  .ip-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .ip-group { display: flex; align-items: center; gap: 2px; padding: 2px; border-radius: 999px;
    background: color-mix(in srgb, var(--ink) 5%, transparent); }
  .ip-end { margin-left: auto; flex-wrap: wrap; background: none; gap: 4px; }
  .ip-btn { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 34px; height: 34px;
    padding: 0 7px; border: 0; border-radius: 999px; background: none; color: var(--ink); font: 600 12.5px/1 var(--f-body); cursor: pointer; }
  .ip-btn.wide { padding: 0 10px; border: 1px solid var(--rim); background: var(--raised); }
  .ip-btn.primary { background: var(--accent); color: var(--accent-ink); border-color: transparent; }
  .ip-btn svg { width: 18px; height: 18px; flex: none; }
  @media (hover: hover) {
    .ip-btn:hover:not(:disabled):not(.primary):not([aria-pressed="true"]):not([aria-checked="true"]) { color: var(--accent); }
  }
  .ip-btn[aria-pressed="true"], .ip-btn[aria-checked="true"] { background: var(--accent); color: var(--accent-ink); }
  .ip-btn.wide[aria-pressed="true"] { border-color: transparent; }
  .ip-btn:disabled { opacity: .35; cursor: default; }
  .ip-btn:focus-visible, .ip-dot:focus-visible, .ip-size:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .ip-more { font-size: 9px; margin-left: -3px; opacity: .7; }
  .ip-shapes { display: inline-flex; align-items: center; gap: 2px; }
  .ip-menu { display: inline-flex; gap: 2px; padding-left: 4px; margin-left: 2px; border-left: 1px solid var(--line); }
  .ip-dot { width: 26px; height: 26px; margin: 0 2px; border-radius: 50%; border: 2px solid transparent; background: var(--c); cursor: pointer;
    box-shadow: inset 0 0 0 2px var(--surf, #fff); }
  :global(:root[data-mode="dark"]) .ip-dot { background: var(--cd, var(--c)); }
  .ip-dot[aria-pressed="true"] { border-color: var(--accent); }
  .ip-size { display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 50%; background: none; cursor: pointer; }
  .ip-size i { width: var(--s); height: var(--s); border-radius: 50%; background: var(--ink); }
  .ip-size[aria-pressed="true"] { background: var(--accent-soft); }
  .ip-size[aria-pressed="true"] i { background: var(--accent); }
  .ip-sep { width: 1px; height: 20px; margin: 0 4px; background: var(--line); }

  .ip-scroll { display: flex; flex-direction: column; gap: 6px; }
  .ip-sheet { position: relative; width: 100%; border-radius: 8px; overflow: hidden; background: var(--raised);
    border: 1px solid var(--rim); box-shadow: inset 0 1px 3px rgba(0,0,0,.05); }
  :global(:root[data-mode="dark"]) .ip-sheet { background: color-mix(in srgb, var(--surf) 70%, #000); }
  .ip-under { position: absolute; inset: 0 0 auto; }
  .ip-under img { display: block; width: 100%; max-width: none; border-radius: 0; }
  .ip-sheet canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .ip-live { touch-action: none; cursor: crosshair; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  .ip-grow { align-self: center; border: 1px dashed var(--rim); background: none; color: var(--muted); border-radius: 999px; padding: 6px 14px;
    font: 600 12.5px/1 var(--f-body); cursor: pointer; }
  .ip-grow:hover:not(:disabled) { color: var(--accent); border-color: var(--accent); }
  .ip-toast { position: fixed; left: 50%; bottom: calc(96px + env(safe-area-inset-bottom)); transform: translateX(-50%); margin: 0; padding: 7px 12px; border-radius: 999px;
    background: var(--ink); color: var(--bg, #fff); font-size: 12.5px; white-space: nowrap; pointer-events: none; z-index: 6; }

  /* focus mode: the whole screen */
  .ip.focus { position: fixed; inset: 0; z-index: 1000; gap: 0; background: var(--bg, #fff); }
  .ip.focus .ip-bar { padding: max(8px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 8px max(12px, env(safe-area-inset-left));
    border-bottom: 1px solid var(--line); background: var(--surf); }
  .ip.focus .ip-scroll { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
    padding: 14px max(12px, env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left)); }
  .ip.focus .ip-sheet, .ip.focus .ip-ref { width: min(100%, 1100px); margin-inline: auto; flex: none; }
  .ip-ref summary { cursor: pointer; font-weight: 600; color: var(--accent); padding: 4px 0; }
  .ip-ref img { margin: 4px auto 0; }
  :global(html.ip-locked), :global(html.ip-locked body) { overflow: hidden; }

  /* narrow screens: one row of tools that scrolls sideways, icons only */
  @media (max-width: 700px) {
    .ip-bar { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin-inline: -4px; padding-inline: 4px; }
    .ip-bar::-webkit-scrollbar { display: none; }
    .ip-group, .ip-end { flex: none; flex-wrap: nowrap; }
    .ip-end { margin-left: 0; }
    .ip-lbl { display: none; }
    .ip-btn.wide { padding: 0 9px; }
  }
  :global(:root[data-surface="phone"]) .ip-btn { min-width: 38px; height: 38px; }
</style>
