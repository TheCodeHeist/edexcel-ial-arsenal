<script lang="ts">
  /* Interactive 2D Electric Field Sandbox:
     - Drag +Q and -Q point charges directly on the canvas; streamlines and equipotential contours update live.
     - Drag the yellow +q test probe directly to read |E| and V (and find neutral points).
     - Click "Release +q" or "Release -q" to launch a moving test charge that accelerates in the field with a trail! */
  import { onMount } from 'svelte';
  import { evalRadial, chargeRadius, type PointCharge } from './electric';
  import { frameReady } from '../../lib/perf';

  let {
    charges = $bindable<PointCharge[]>([]),
    selectedIdx = $bindable<number | null>(0),
    probeX = $bindable(0),
    probeY = $bindable(0.7),
    showEquipot = true,
    hidden = false,
    onMutate,
  }: {
    charges: PointCharge[];
    selectedIdx: number | null;
    probeX: number;
    probeY: number;
    showEquipot: boolean;
    hidden?: boolean;
    onMutate?: () => void;
  } = $props();

  let canvas = $state<HTMLCanvasElement | null>(null);
  let wrap = $state<HTMLDivElement | null>(null);
  let cssW = $state(640);
  let cssH = $state(420);
  let hoverCursor = $state<'default' | 'grab' | 'grabbing'>('default');

  const WORLD_X = 3.6;
  const WORLD_Y = $derived((WORLD_X * cssH) / Math.max(1, cssW));
  const toScreen = (wx: number, wy: number): [number, number] => [
    ((wx + WORLD_X) / (2 * WORLD_X)) * cssW,
    ((WORLD_Y - wy) / (2 * WORLD_Y)) * cssH,
  ];
  const toWorld = (sx: number, sy: number): [number, number] => [
    (sx / Math.max(1, cssW)) * (2 * WORLD_X) - WORLD_X,
    WORLD_Y - (sy / Math.max(1, cssH)) * (2 * WORLD_Y),
  ];

  type DragState =
    | { kind: 'charge'; idx: number; offX: number; offY: number }
    | { kind: 'probe'; offX: number; offY: number };

  let drag: DragState | null = null;

  // Released dynamic test particle
  interface TestParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    sign: 1 | -1;
    trail: [number, number][];
    alive: boolean;
  }
  let particle: TestParticle | null = null;

  export function releaseTestCharge(sign: 1 | -1) {
    particle = { x: probeX, y: probeY, vx: 0, vy: 0, sign, trail: [[probeX, probeY]], alive: true };
  }
  export function clearTestCharge() {
    particle = null;
  }

  function pointerWorld(e: PointerEvent): [number, number] {
    if (!canvas) return [0, 0];
    const r = canvas.getBoundingClientRect();
    return toWorld(e.clientX - r.left, e.clientY - r.top);
  }

  function hitTest(wx: number, wy: number): DragState | null {
    // 1. Test probe
    if (Math.hypot(wx - probeX, wy - probeY) < 0.32) {
      return { kind: 'probe', offX: probeX - wx, offY: probeY - wy };
    }
    // 2. Charges
    for (let i = charges.length - 1; i >= 0; i--) {
      const c = charges[i];
      if (Math.hypot(wx - c.x, wy - c.y) < chargeRadius(c.qMicro) + 0.14) {
        return { kind: 'charge', idx: i, offX: c.x - wx, offY: c.y - wy };
      }
    }
    return null;
  }

  function onPointerDown(e: PointerEvent) {
    if (!canvas) return;
    const [wx, wy] = pointerWorld(e);
    const hit = hitTest(wx, wy);
    if (!hit) {
      selectedIdx = null;
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    if (hit.kind === 'charge') selectedIdx = hit.idx;
    drag = hit;
    hoverCursor = 'grabbing';
  }

  function onPointerMove(e: PointerEvent) {
    const [wx, wy] = pointerWorld(e);
    if (!drag) {
      hoverCursor = hitTest(wx, wy) ? 'grab' : 'default';
      return;
    }
    const padX = WORLD_X - 0.35;
    const padY = WORLD_Y - 0.35;
    if (drag.kind === 'probe') {
      probeX = Number(Math.max(-padX, Math.min(padX, wx + drag.offX)).toFixed(2));
      probeY = Number(Math.max(-padY, Math.min(padY, wy + drag.offY)).toFixed(2));
    } else if (drag.kind === 'charge') {
      const c = charges[drag.idx];
      if (c) {
        c.x = Number(Math.max(-padX, Math.min(padX, wx + drag.offX)).toFixed(2));
        c.y = Number(Math.max(-padY, Math.min(padY, wy + drag.offY)).toFixed(2));
        onMutate?.();
      }
    }
  }

  function onPointerUp(e: PointerEvent) {
    if (drag && canvas?.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    drag = null;
    hoverCursor = 'default';
  }

  function traceFieldLine(sx: number, sy: number, dir: 1 | -1): [number, number][] {
    const pts: [number, number][] = [[sx, sy]];
    let x = sx, y = sy;
    const ds = 0.075;
    for (let step = 0; step < 150; step++) {
      const f1 = evalRadial(charges, x, y);
      if (f1.eMag < 1e-2) break;
      const mx = x + (dir * f1.ex / f1.eMag) * ds * 0.5;
      const my = y + (dir * f1.ey / f1.eMag) * ds * 0.5;
      const f2 = evalRadial(charges, mx, my);
      if (f2.eMag < 1e-2) break;
      x += (dir * f2.ex / f2.eMag) * ds;
      y += (dir * f2.ey / f2.eMag) * ds;
      pts.push([x, y]);
      if (Math.abs(x) > WORLD_X + 0.5 || Math.abs(y) > WORLD_Y + 0.5) break;
      if (step > 3 && charges.some((c) => Math.hypot(x - c.x, y - c.y) < chargeRadius(c.qMicro) * 0.88)) break;
    }
    return pts;
  }

  function drawEquipotentials(ctx: CanvasRenderingContext2D, isLight: boolean) {
    if (!showEquipot || !charges.length) return;
    const cols = 48;
    const rows = Math.max(26, Math.round((cols * cssH) / Math.max(1, cssW)));
    const grid: number[][] = [];
    for (let j = 0; j <= rows; j++) {
      const row: number[] = [];
      const wy = WORLD_Y - (j / rows) * (2 * WORLD_Y);
      for (let i = 0; i <= cols; i++) {
        const wx = -WORLD_X + (i / cols) * (2 * WORLD_X);
        row.push(evalRadial(charges, wx, wy).v);
      }
      grid.push(row);
    }

    const levels = [-3.5e5, -1.8e5, -9e4, -4.5e4, 0, 4.5e4, 9e4, 1.8e5, 3.5e5];
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.25;

    for (const lv of levels) {
      ctx.strokeStyle =
        lv === 0
          ? (isLight ? 'rgba(15,23,42,0.34)' : 'rgba(226,232,240,0.38)')
          : lv > 0
            ? (isLight ? 'rgba(220,38,38,0.34)' : 'rgba(248,113,113,0.34)')
            : (isLight ? 'rgba(37,99,235,0.34)' : 'rgba(96,165,250,0.34)');
      ctx.beginPath();
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const v00 = grid[j][i] - lv;
          const v10 = grid[j][i + 1] - lv;
          const v11 = grid[j + 1][i + 1] - lv;
          const v01 = grid[j + 1][i] - lv;
          const segs: [number, number][] = [];
          const x0 = (i / cols) * cssW, x1 = ((i + 1) / cols) * cssW;
          const y0 = (j / rows) * cssH, y1 = ((j + 1) / rows) * cssH;
          if ((v00 > 0) !== (v10 > 0)) segs.push([x0 + (v00 / (v00 - v10)) * (x1 - x0), y0]);
          if ((v10 > 0) !== (v11 > 0)) segs.push([x1, y0 + (v10 / (v10 - v11)) * (y1 - y0)]);
          if ((v11 > 0) !== (v01 > 0)) segs.push([x0 + (v01 / (v01 - v11)) * (x1 - x0), y1]);
          if ((v01 > 0) !== (v00 > 0)) segs.push([x0, y0 + (v00 / (v00 - v01)) * (y1 - y0)]);
          if (segs.length >= 2) {
            ctx.moveTo(segs[0][0], segs[0][1]);
            ctx.lineTo(segs[1][0], segs[1][1]);
          }
        }
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  function draw(ctx: CanvasRenderingContext2D, isLight: boolean) {
    const bg = isLight ? '#f4f6fa' : '#0b1020';
    const lineCol = isLight ? 'rgba(37,99,235,0.68)' : 'rgba(96,165,250,0.68)';
    const arrowCol = isLight ? '#1d4ed8' : '#93c5fd';
    const ink = isLight ? '#0f172a' : '#f1f5f9';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    // 1. Equipotential contours
    drawEquipotentials(ctx, isLight);

    // 2. Electric field lines
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.65;
    for (const c of charges) {
      const nSeeds = Math.max(8, Math.min(20, Math.round(Math.abs(c.qMicro) * 4)));
      const dir: 1 | -1 = c.qMicro >= 0 ? 1 : -1;
      const r0 = chargeRadius(c.qMicro) + 0.04;

      for (let k = 0; k < nSeeds; k++) {
        const a = (k / nSeeds) * Math.PI * 2 + 0.12;
        const pts = traceFieldLine(c.x + r0 * Math.cos(a), c.y + r0 * Math.sin(a), dir);
        if (pts.length < 3) continue;
        // Avoid double-drawing lines that start on -Q and hit a +Q (already drawn from +Q)
        if (dir === -1) {
          const last = pts[pts.length - 1];
          const hitPos = charges.some((o) => o.qMicro > 0 && Math.hypot(last[0] - o.x, last[1] - o.y) < chargeRadius(o.qMicro) + 0.1);
          if (hitPos) continue;
        }
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const [sx, sy] = toScreen(pts[i][0], pts[i][1]);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();

        // Directional arrowhead (always points in +E direction!)
        const mid = Math.floor(pts.length * 0.45);
        if (mid > 1 && mid < pts.length - 1) {
          const [ax, ay] = toScreen(pts[mid][0], pts[mid][1]);
          const [bx, by] = toScreen(pts[mid + dir][0], pts[mid + dir][1]);
          const ang = Math.atan2(by - ay, bx - ax);
          ctx.save();
          ctx.translate(ax, ay);
          ctx.rotate(ang);
          ctx.fillStyle = arrowCol;
          ctx.beginPath();
          ctx.moveTo(4.5, 0);
          ctx.lineTo(-3.5, -3.2);
          ctx.lineTo(-2, 0);
          ctx.lineTo(-3.5, 3.2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // 3. Released dynamic test charge + trail
    if (particle) {
      ctx.strokeStyle = particle.sign > 0 ? '#facc15' : '#34d399';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i < particle.trail.length; i++) {
        const [sx, sy] = toScreen(particle.trail[i][0], particle.trail[i][1]);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      const [px, py] = toScreen(particle.x, particle.y);
      ctx.fillStyle = particle.sign > 0 ? '#facc15' : '#34d399';
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(particle.sign > 0 ? '+' : '−', px, py + 0.5);
    }

    // 4. Point charges
    const pxPerUnit = cssW / (2 * WORLD_X);
    charges.forEach((c, idx) => {
      const [sx, sy] = toScreen(c.x, c.y);
      const rPx = chargeRadius(c.qMicro) * pxPerUnit;
      const isPos = c.qMicro >= 0;

      if (selectedIdx === idx) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(sx, sy, rPx + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = isPos ? '#dc2626' : '#2563eb';
      ctx.beginPath();
      ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${isPos ? '+' : '−'}${Math.abs(c.qMicro)}μC`, sx, sy + 0.5);
    });

    // 5. Draggable +q test probe + E vector arrow
    const [prx, pry] = toScreen(probeX, probeY);
    const f = evalRadial(charges, probeX, probeY);
    if (!f.insideCharge && f.eMag > 1e3) {
      const len = Math.min(64, 18 + Math.log10(f.eMag / 1e3) * 14);
      const ux = f.ex / f.eMag;
      const uy = -f.ey / f.eMag; // screen y inverted
      ctx.strokeStyle = '#facc15';
      ctx.fillStyle = '#facc15';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(prx, pry);
      ctx.lineTo(prx + ux * len, pry + uy * len);
      ctx.stroke();
      const ang = Math.atan2(uy, ux);
      ctx.save();
      ctx.translate(prx + ux * len, pry + uy * len);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-4, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(prx, pry, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+q', prx, pry + 0.5);
  }

  onMount(() => {
    if (!wrap) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 10 && r.height > 10) {
        cssW = Math.round(r.width);
        cssH = Math.round(r.height);
      }
    });
    ro.observe(wrap);

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const g = frameReady(now, last);
      if (g === 'go') {
        const dt = Math.min(0.04, Math.max(0.004, (now - last) / 1000));
        last = now;

        if (!hidden && canvas) {
          // Step released test particle if alive
          if (particle && particle.alive) {
            const f = evalRadial(charges, particle.x, particle.y);
            if (f.insideCharge || Math.abs(particle.x) > WORLD_X + 0.4 || Math.abs(particle.y) > WORLD_Y + 0.4) {
              particle.alive = false;
            } else {
              const accelScale = 6e-6; // visually smooth acceleration
              particle.vx += particle.sign * f.ex * accelScale * dt;
              particle.vy += particle.sign * f.ey * accelScale * dt;
              // Clamp max speed so it doesn't tunnel through charges
              const sp = Math.hypot(particle.vx, particle.vy);
              if (sp > 5.5) { particle.vx = (particle.vx / sp) * 5.5; particle.vy = (particle.vy / sp) * 5.5; }
              particle.x += particle.vx * dt;
              particle.y += particle.vy * dt;
              particle.trail.push([particle.x, particle.y]);
              if (particle.trail.length > 140) particle.trail.shift();
            }
          }

          const ctx = canvas.getContext('2d');
          if (ctx) {
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const pw = Math.round(cssW * dpr);
            const ph = Math.round(cssH * dpr);
            if (canvas.width !== pw || canvas.height !== ph) {
              canvas.width = pw;
              canvas.height = ph;
            }
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const isLight = document.documentElement.dataset.theme === 'light';
            draw(ctx, isLight);
          }
        }
      } else if (g === 'hidden') {
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  });
</script>

<div class="fl-canvas-wrap" bind:this={wrap}>
  <canvas
    bind:this={canvas}
    class="fl-canvas"
    style:cursor={hoverCursor}
    aria-label="Interactive electric field sandbox. Drag charges to move them and drag the yellow test probe to measure E and V."
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
  ></canvas>
</div>
