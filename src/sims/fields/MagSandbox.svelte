<script lang="ts">
  /* Interactive 2D Magnetic Field Sandbox: drag & rotate bar magnets, toggle field lines / compass grid / iron filings,
     and move a live plotting compass & B-field probe to discover neutral points. */
  import { onMount } from 'svelte';
  import {
    evalMagField, insideMagnet, magnetPoles, MAG_HALF_LEN, MAG_HALF_W,
    type BarMagnet,
  } from './magnetic';

  let {
    magnets = $bindable<BarMagnet[]>([]),
    selectedId = $bindable<number | null>(null),
    probe = $bindable<[number, number]>([0, 1.35]),
    showLines = true,
    gridMode = 'compass' as 'compass' | 'filings' | 'none',
    showProbe = true,
  }: {
    magnets: BarMagnet[];
    selectedId: number | null;
    probe: [number, number];
    showLines: boolean;
    gridMode: 'compass' | 'filings' | 'none';
    showProbe: boolean;
  } = $props();

  let canvas = $state<HTMLCanvasElement | null>(null);
  let wrap = $state<HTMLDivElement | null>(null);
  let cssW = $state(640);
  let cssH = $state(420);

  // World coordinate bounds: x in [-WORLD_X, WORLD_X], y in [-WORLD_Y, WORLD_Y]
  const WORLD_X = 5.0;
  const WORLD_Y = $derived((WORLD_X * cssH) / Math.max(1, cssW));

  const toScreen = (wx: number, wy: number): [number, number] => [
    ((wx + WORLD_X) / (2 * WORLD_X)) * cssW,
    ((WORLD_Y - wy) / (2 * WORLD_Y)) * cssH,
  ];
  const toWorld = (sx: number, sy: number): [number, number] => [
    (sx / Math.max(1, cssW)) * (2 * WORLD_X) - WORLD_X,
    WORLD_Y - (sy / Math.max(1, cssH)) * (2 * WORLD_Y),
  ];

  // Pointer drag state
  type DragKind =
    | { kind: 'magnet'; id: number; offX: number; offY: number }
    | { kind: 'rotate'; id: number }
    | { kind: 'probe'; offX: number; offY: number };

  let drag = $state<DragKind | null>(null);
  let hoverCursor = $state<'default' | 'grab' | 'grabbing' | 'crosshair'>('default');

  const ROT_HANDLE_DIST = MAG_HALF_LEN + 0.44;
  function rotHandlePos(m: BarMagnet): [number, number] {
    return [m.x + ROT_HANDLE_DIST * Math.cos(m.angle), m.y + ROT_HANDLE_DIST * Math.sin(m.angle)];
  }

  function pointerWorld(e: PointerEvent): [number, number] {
    if (!canvas) return [0, 0];
    const r = canvas.getBoundingClientRect();
    return toWorld(e.clientX - r.left, e.clientY - r.top);
  }

  function hitTest(wx: number, wy: number): DragKind | null {
    // 1. Rotation handle of selected magnet (or any magnet)
    for (let i = magnets.length - 1; i >= 0; i--) {
      const m = magnets[i];
      if (selectedId === m.id) {
        const [hx, hy] = rotHandlePos(m);
        if (Math.hypot(wx - hx, wy - hy) < 0.34) return { kind: 'rotate', id: m.id };
      }
    }
    // 2. Plotting compass probe
    if (showProbe && Math.hypot(wx - probe[0], wy - probe[1]) < 0.42) {
      return { kind: 'probe', offX: probe[0] - wx, offY: probe[1] - wy };
    }
    // 3. Magnet body
    for (let i = magnets.length - 1; i >= 0; i--) {
      const m = magnets[i];
      if (insideMagnet(m, wx, wy, 0.1)) {
        return { kind: 'magnet', id: m.id, offX: m.x - wx, offY: m.y - wy };
      }
    }
    return null;
  }

  function onPointerDown(e: PointerEvent) {
    if (!canvas) return;
    const [wx, wy] = pointerWorld(e);
    const hit = hitTest(wx, wy);
    if (!hit) {
      selectedId = null;
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    if (hit.kind === 'magnet' || hit.kind === 'rotate') selectedId = hit.id;
    drag = hit;
    hoverCursor = 'grabbing';
  }

  function onPointerMove(e: PointerEvent) {
    const [wx, wy] = pointerWorld(e);
    if (!drag) {
      const hit = hitTest(wx, wy);
      hoverCursor = !hit ? 'default' : hit.kind === 'rotate' ? 'crosshair' : 'grab';
      return;
    }
    const d = drag;
    const padX = WORLD_X - 0.55;
    const padY = WORLD_Y - 0.45;
    if (d.kind === 'probe') {
      probe = [
        Math.max(-padX, Math.min(padX, wx + d.offX)),
        Math.max(-padY, Math.min(padY, wy + d.offY)),
      ];
    } else if (d.kind === 'magnet') {
      const m = magnets.find((x) => x.id === d.id);
      if (m) {
        m.x = Math.max(-padX, Math.min(padX, wx + d.offX));
        m.y = Math.max(-padY, Math.min(padY, wy + d.offY));
      }
    } else if (d.kind === 'rotate') {
      const m = magnets.find((x) => x.id === d.id);
      if (m) {
        let ang = Math.atan2(wy - m.y, wx - m.x);
        // Gentle snap near multiples of 15° when close, or smooth otherwise
        const step = Math.PI / 12;
        const snapped = Math.round(ang / step) * step;
        if (Math.abs(ang - snapped) < 0.055) ang = snapped;
        m.angle = ang;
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

  function traceLine(sx: number, sy: number, dir: 1 | -1, maxSteps: number): [number, number][] {
    const pts: [number, number][] = [[sx, sy]];
    let x = sx, y = sy;
    const ds = 0.095;
    const boundX = WORLD_X + 0.8;
    const boundY = WORLD_Y + 0.8;

    for (let step = 0; step < maxSteps; step++) {
      const f1 = evalMagField(magnets, x, y);
      if (f1.bMag < 1e-4) break;
      const vx1 = (dir * f1.bx) / f1.bMag;
      const vy1 = (dir * f1.by) / f1.bMag;
      // RK2 midpoint
      const mx = x + vx1 * ds * 0.5;
      const my = y + vy1 * ds * 0.5;
      const f2 = evalMagField(magnets, mx, my);
      if (f2.bMag < 1e-4) break;
      const vx2 = (dir * f2.bx) / f2.bMag;
      const vy2 = (dir * f2.by) / f2.bMag;

      x += vx2 * ds;
      y += vy2 * ds;
      pts.push([x, y]);

      if (Math.abs(x) > boundX || Math.abs(y) > boundY) break;
      // Stop if we entered any magnet body after leaving the seed
      if (step > 3 && magnets.some((m) => insideMagnet(m, x, y, -0.02))) break;
    }
    return pts;
  }

  function draw() {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Theme-aware colours from document root
    const isLight = document.documentElement.dataset.theme === 'light';
    const bg = isLight ? '#f4f6fa' : '#0b1020';
    const gridDot = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.10)';
    const lineCol = isLight ? 'rgba(37,99,235,0.68)' : 'rgba(96,165,250,0.66)';
    const arrowCol = isLight ? '#1d4ed8' : '#93c5fd';
    const filingCol = isLight ? 'rgba(30,41,59,0.52)' : 'rgba(203,213,225,0.48)';
    const inkCol = isLight ? '#0f172a' : '#f1f5f9';
    const probeFill = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.88)';
    const probeRing = isLight ? '#334155' : '#94a3b8';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    // Subtle coordinate dot grid
    ctx.fillStyle = gridDot;
    for (let gx = -4; gx <= 4; gx++) {
      for (let gy = -3; gy <= 3; gy++) {
        const [sx, sy] = toScreen(gx, gy);
        ctx.beginPath();
        ctx.arc(sx, sy, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 1. Compass needle grid OR Iron filings
    if (gridMode !== 'none') {
      const cols = gridMode === 'filings' ? 28 : 17;
      const rows = Math.max(8, Math.round((cols * cssH) / Math.max(1, cssW)));
      const dx = (2 * WORLD_X) / cols;
      const dy = (2 * WORLD_Y) / rows;
      for (let ix = 0; ix < cols; ix++) {
        for (let iy = 0; iy < rows; iy++) {
          const wx = -WORLD_X + (ix + 0.5) * dx;
          const wy = -WORLD_Y + (iy + 0.5) * dy;
          if (magnets.some((m) => insideMagnet(m, wx, wy, 0.08))) continue;
          const f = evalMagField(magnets, wx, wy);
          if (f.bMag < 0.08) continue;
          const [sx, sy] = toScreen(wx, wy);
          const ang = Math.atan2(-f.by, f.bx); // screen y is inverted
          const alpha = Math.min(0.92, 0.22 + 0.28 * Math.log1p(f.bMag * 0.35));

          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang);
          if (gridMode === 'filings') {
            ctx.strokeStyle = filingCol;
            ctx.globalAlpha = alpha;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(-6, 0);
            ctx.lineTo(6, 0);
            ctx.stroke();
          } else {
            // Miniature red (N) / blue (S) compass needle
            const L = 8.5;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.moveTo(L, 0);
            ctx.lineTo(0, -2.5);
            ctx.lineTo(0, 2.5);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = isLight ? '#64748b' : '#94a3b8';
            ctx.beginPath();
            ctx.moveTo(-L, 0);
            ctx.lineTo(0, -2.2);
            ctx.lineTo(0, 2.2);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }
      }
    }

    // 2. Magnetic field lines (seeded around N and S poles of every magnet)
    if (showLines && magnets.length > 0) {
      ctx.lineWidth = 1.65;
      for (const m of magnets) {
        const seedsPerPole = Math.max(8, Math.min(16, Math.round(10 * m.strength)));
        const { nx, ny, sx: spx, sy: spy } = magnetPoles(m);
        const seedR = 0.30;

        for (const pole of ['N', 'S'] as const) {
          const px = pole === 'N' ? nx : spx;
          const py = pole === 'N' ? ny : spy;
          const dir: 1 | -1 = pole === 'N' ? 1 : -1;
          for (let k = 0; k < seedsPerPole; k++) {
            const a = m.angle + (k / seedsPerPole) * Math.PI * 2 + (pole === 'S' ? Math.PI / seedsPerPole : 0);
            const x0 = px + seedR * Math.cos(a);
            const y0 = py + seedR * Math.sin(a);
            if (insideMagnet(m, x0, y0, -0.05)) continue;
            // Only trace S-pole lines if we need incoming lines that escaped the viewport; to avoid double-drawing
            // closed loops, trace all N-pole lines and trace S-pole lines only if they exit the viewport!
            const pts = traceLine(x0, y0, dir, 170);
            if (pts.length < 3) continue;
            if (pole === 'S') {
              const last = pts[pts.length - 1];
              const hitMagnet = magnets.some((mm) => insideMagnet(mm, last[0], last[1], 0.08));
              if (hitMagnet) continue; // already traced from a North pole!
            }

            ctx.strokeStyle = lineCol;
            ctx.beginPath();
            for (let i = 0; i < pts.length; i++) {
              const [ux, uy] = toScreen(pts[i][0], pts[i][1]);
              if (i === 0) ctx.moveTo(ux, uy);
              else ctx.lineTo(ux, uy);
            }
            ctx.stroke();

            // Draw 1–2 directional chevrons along the field line (always pointing in +B direction!)
            const indices = pts.length > 55 ? [Math.floor(pts.length * 0.35), Math.floor(pts.length * 0.7)] : [Math.floor(pts.length * 0.5)];
            for (const idx of indices) {
              if (idx <= 1 || idx >= pts.length - 1) continue;
              const [ax, ay] = toScreen(pts[idx][0], pts[idx][1]);
              const [bx, by] = toScreen(pts[idx + dir][0], pts[idx + dir][1]);
              const ang = Math.atan2(by - ay, bx - ax);
              ctx.save();
              ctx.translate(ax, ay);
              ctx.rotate(ang);
              ctx.fillStyle = arrowCol;
              ctx.beginPath();
              ctx.moveTo(4.5, 0);
              ctx.lineTo(-3.5, -3.2);
              ctx.lineTo(-2.0, 0);
              ctx.lineTo(-3.5, 3.2);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          }
        }
      }
    }

    // 3. Draw bar magnets
    const pxPerUnit = cssW / (2 * WORLD_X);
    for (const m of magnets) {
      const [mx, my] = toScreen(m.x, m.y);
      const halfL = MAG_HALF_LEN * pxPerUnit;
      const halfW = MAG_HALF_W * pxPerUnit;
      const isSel = selectedId === m.id;

      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(-m.angle); // world +y is up, screen +y is down

      // Selection halo
      if (isSel) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-halfL - 4, -halfW - 4, halfL * 2 + 8, halfW * 2 + 8, 7);
        ctx.stroke();
      }

      // Subtle drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.roundRect(-halfL + 2, -halfW + 3, halfL * 2, halfW * 2, 5);
      ctx.fill();

      // South half (left, -x in local coords)
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.roundRect(-halfL, -halfW, halfL, halfW * 2, [5, 0, 0, 5]);
      ctx.fill();

      // North half (right, +x in local coords)
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect(0, -halfW, halfL, halfW * 2, [0, 5, 5, 0]);
      ctx.fill();

      // Crisp border
      ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.35)' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-halfL, -halfW, halfL * 2, halfW * 2, 5);
      ctx.stroke();

      // Labels S and N
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('S', -halfL * 0.5, 0.5);
      ctx.fillText('N', halfL * 0.5, 0.5);

      // Rotation handle when selected
      if (isSel) {
        const handleX = ROT_HANDLE_DIST * pxPerUnit;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(halfL + 4, 0);
        ctx.lineTo(handleX - 7, 0);
        ctx.stroke();

        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(handleX, 0, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Draggable plotting compass & B-probe
    if (showProbe) {
      const [px, py] = toScreen(probe[0], probe[1]);
      const f = evalMagField(magnets, probe[0], probe[1]);
      const isNeutral = !f.inside && f.bMag < 1.2;

      ctx.save();
      ctx.translate(px, py);

      // Outer compass dial
      ctx.fillStyle = probeFill;
      ctx.strokeStyle = isNeutral ? '#22c55e' : probeRing;
      ctx.lineWidth = isNeutral ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tick marks
      ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.22)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 15, Math.sin(a) * 15);
        ctx.lineTo(Math.cos(a) * 19, Math.sin(a) * 19);
        ctx.stroke();
      }

      if (!f.inside && f.bMag >= 0.08) {
        const ang = Math.atan2(-f.by, f.bx);
        ctx.rotate(ang);
        // Red North needle
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(0, -4.5);
        ctx.lineTo(0, 4.5);
        ctx.closePath();
        ctx.fill();
        // Silver South needle
        ctx.fillStyle = isLight ? '#64748b' : '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(-15, 0);
        ctx.lineTo(0, -4);
        ctx.lineTo(0, 4);
        ctx.closePath();
        ctx.fill();
      } else if (isNeutral) {
        ctx.fillStyle = '#22c55e';
        ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('B≈0', 0, 0.5);
      }

      // Centre pivot
      ctx.fillStyle = inkCol;
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  $effect(() => {
    // Re-draw whenever magnets, selection, probe, display toggles, or canvas size change
    void magnets.map((m) => [m.x, m.y, m.angle, m.strength]);
    void selectedId;
    void probe[0];
    void probe[1];
    void showLines;
    void gridMode;
    void showProbe;
    void cssW;
    void cssH;
    draw();
  });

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

    // Also redraw when light/dark theme attribute toggles on <html>
    const mo = new MutationObserver(() => draw());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    return () => { ro.disconnect(); mo.disconnect(); };
  });
</script>

<div class="fl-canvas-wrap" bind:this={wrap}>
  <canvas
    bind:this={canvas}
    class="fl-canvas"
    style:cursor={hoverCursor}
    aria-label="Interactive magnetic field sandbox. Drag magnets to move them, drag the yellow handle to rotate, and drag the compass to measure B."
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
  ></canvas>
</div>
