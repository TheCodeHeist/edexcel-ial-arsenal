<script lang="ts">
  /* Hands-on EM Induction & Lenz's Law Workbench:
     - 'magnet': grab & drag the bar magnet through the coil at any speed; live centre-zero galvanometer, glowing bulb,
       induced coil N/S poles, animated winding currents, opposing Lenz force arrow, and streaming NΦ/ε callbacks.
     - 'eddy': drop identical magnets down Plastic, Aluminium, and Copper tubes side-by-side to see eddy-current braking. */
  import { onMount } from 'svelte';
  import { magnetFluxEmf } from './induction';
  import { frameReady } from '../../lib/perf';

  export interface LiveSample {
    flux: number;
    emf: number;
    x: number;
    v: number;
  }

  let {
    mode = 'magnet',
    turns = 200,
    polarity = 1 as 1 | -1,
    hidden = false,
    onSample,
  }: {
    mode: 'magnet' | 'eddy';
    turns: number;
    polarity: 1 | -1;
    hidden?: boolean;
    onSample?: (s: LiveSample) => void;
  } = $props();

  let canvas = $state<HTMLCanvasElement | null>(null);
  let wrap = $state<HTMLDivElement | null>(null);
  let cssW = $state(640);
  let cssH = $state(420);

  // ---- Magnet-and-coil state ----
  let magX = -1.65;        // world units (-2.3 .. 2.3), coil centred at 0
  let magV = 0;            // smoothed velocity (world units / s)
  let dragging = false;
  let dragOffX = 0;
  let targetX: number | null = null;
  let autoTarget: { x: number; speed: number } | null = null;
  let needleAngle = 0;     // damped galvanometer needle angle
  let currentPhase = 0;    // animates current flow arrows on windings
  let hoverCursor = $state<'default' | 'grab' | 'grabbing'>('default');

  // ---- Eddy-current tube state ----
  interface TubeDrop {
    name: string;
    mat: 'plastic' | 'aluminium' | 'copper';
    color: string;
    ringColor: string;
    dragK: number; // F_eddy / m = dragK * v (s^-1)
    y: number;     // 0 (top) .. 1 (bottom)
    v: number;     // normalized units / s
    time: number;
    done: boolean;
  }
  const makeTubes = (): TubeDrop[] => [
    { name: 'Plastic', mat: 'plastic', color: '#94a3b8', ringColor: 'transparent', dragK: 0.0, y: 0, v: 0, time: 0, done: false },
    { name: 'Aluminium', mat: 'aluminium', color: '#60a5fa', ringColor: '#38bdf8', dragK: 4.8, y: 0, v: 0, time: 0, done: false },
    { name: 'Copper', mat: 'copper', color: '#f59e0b', ringColor: '#fb923c', dragK: 11.5, y: 0, v: 0, time: 0, done: false },
  ];
  let tubes: TubeDrop[] = makeTubes();
  let eddyRunning = false;

  // Exposed imperative actions for buttons in Induction.svelte
  export function plunge(speed: number) {
    autoTarget = { x: magX < 0 ? 1.65 : -1.65, speed };
  }
  export function resetMagnet() {
    autoTarget = null;
    targetX = null;
    magX = -1.65;
    magV = 0;
  }
  export function dropEddy() {
    tubes = makeTubes();
    eddyRunning = true;
  }
  export function resetEddy() {
    tubes = makeTubes();
    eddyRunning = false;
  }

  // Coordinate mapping for magnet mode: x in [-2.6, 2.6] mapped to canvas width
  const WORLD_X = 2.6;
  const toScreenX = (wx: number) => ((wx + WORLD_X) / (2 * WORLD_X)) * cssW;
  const toWorldX = (sx: number) => (sx / Math.max(1, cssW)) * (2 * WORLD_X) - WORLD_X;

  function onPointerDown(e: PointerEvent) {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;

    if (mode === 'eddy') {
      dropEddy();
      return;
    }

    const wx = toWorldX(sx);
    const magY = cssH * 0.62;
    if (Math.abs(wx - magX) < 0.72 && Math.abs(sy - magY) < 42) {
      dragging = true;
      autoTarget = null;
      dragOffX = magX - wx;
      targetX = magX;
      hoverCursor = 'grabbing';
      canvas.setPointerCapture(e.pointerId);
    }
  }

  function onPointerMove(e: PointerEvent) {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    if (mode === 'eddy') {
      hoverCursor = 'grab';
      return;
    }
    const wx = toWorldX(sx);
    if (!dragging) {
      const magY = cssH * 0.62;
      hoverCursor = Math.abs(wx - magX) < 0.72 && Math.abs(sy - magY) < 42 ? 'grab' : 'default';
      return;
    }
    targetX = Math.max(-2.15, Math.min(2.15, wx + dragOffX));
  }

  function onPointerUp(e: PointerEvent) {
    if (dragging && canvas?.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    dragging = false;
    targetX = null;
    hoverCursor = 'default';
  }

  function drawMagnetScene(ctx: CanvasRenderingContext2D, isLight: boolean, flux: number, emf: number) {
    const bg = isLight ? '#f4f6fa' : '#0b1020';
    const ink = isLight ? '#0f172a' : '#f1f5f9';
    const muted = isLight ? '#475569' : '#94a3b8';
    const panelBg = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.88)';
    const border = isLight ? 'rgba(15,23,42,0.18)' : 'rgba(148,163,184,0.24)';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const cy = cssH * 0.62;
    const coilX = toScreenX(0);
    const coilW = Math.min(180, cssW * 0.28);
    const coilH = 82;
    const wireY = cy - coilH * 0.5 - 38;

    // 1. Galvanometer (top centre-right) & Lamp (top centre-left) wired to coil
    const galvX = coilX + 68;
    const galvY = cssH * 0.22;
    const lampX = coilX - 68;
    const lampY = cssH * 0.22;

    // Connecting wires from coil to lamp & galvanometer
    ctx.strokeStyle = isLight ? '#b45309' : '#d97706';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(coilX - coilW * 0.44, cy - coilH * 0.48);
    ctx.lineTo(coilX - coilW * 0.44, wireY);
    ctx.lineTo(lampX, wireY);
    ctx.lineTo(lampX, lampY + 18);
    ctx.moveTo(lampX + 18, lampY);
    ctx.lineTo(galvX - 38, galvY);
    ctx.moveTo(galvX, galvY + 38);
    ctx.lineTo(galvX, wireY);
    ctx.lineTo(coilX + coilW * 0.44, wireY);
    ctx.lineTo(coilX + coilW * 0.44, cy - coilH * 0.48);
    ctx.stroke();

    // Glowing indicator bulb (brightness ∝ |ε|)
    const glow = Math.min(1, Math.abs(emf) / 2.6);
    if (glow > 0.04) {
      const gr = ctx.createRadialGradient(lampX, lampY, 4, lampX, lampY, 26 + glow * 26);
      gr.addColorStop(0, `rgba(250, 204, 21, ${(0.75 * glow).toFixed(2)})`);
      gr.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(lampX, lampY, 52, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = glow > 0.05 ? `rgba(253, 224, 71, ${(0.25 + 0.75 * glow).toFixed(2)})` : panelBg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(lampX, lampY, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = muted;
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('LAMP', lampX, lampY + 30);

    // Centre-zero Galvanometer dial
    const gR = 38;
    ctx.fillStyle = panelBg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(galvX, galvY, gR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Scale ticks (-5 .. 0 .. +5)
    for (let i = -4; i <= 4; i++) {
      const a = -Math.PI / 2 + (i / 4) * 1.15;
      const inner = i === 0 ? gR - 11 : gR - 8;
      ctx.strokeStyle = i === 0 ? '#22c55e' : muted;
      ctx.lineWidth = i === 0 ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.moveTo(galvX + Math.cos(a) * inner, galvY + Math.sin(a) * inner);
      ctx.lineTo(galvX + Math.cos(a) * (gR - 3), galvY + Math.sin(a) * (gR - 3));
      ctx.stroke();
    }
    ctx.fillStyle = muted;
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('0', galvX, galvY - 17);
    ctx.fillText('−', galvX - 24, galvY - 6);
    ctx.fillText('+', galvX + 24, galvY - 6);
    ctx.fillText('GALVANOMETER', galvX, galvY + gR + 14);

    // Needle
    ctx.save();
    ctx.translate(galvX, galvY + 6);
    ctx.rotate(needleAngle);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(0, -gR + 10);
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Back half of coil windings (behind magnet!)
    const nLoops = Math.max(5, Math.min(12, Math.round(turns / 45)));
    const loopSpacing = coilW / nLoops;
    ctx.strokeStyle = isLight ? 'rgba(180,83,9,0.45)' : 'rgba(217,119,6,0.42)';
    ctx.lineWidth = 4;
    for (let i = 0; i < nLoops; i++) {
      const lx = coilX - coilW / 2 + (i + 0.5) * loopSpacing;
      ctx.beginPath();
      ctx.ellipse(lx, cy, 8, coilH * 0.5, 0, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
    }

    // 3. Bar magnet + moving magnetic field lines
    const mx = toScreenX(magX);
    const magW = 112;
    const magH = 34;

    // Dipole field loops carried by the magnet
    ctx.strokeStyle = isLight ? 'rgba(37,99,235,0.42)' : 'rgba(96,165,250,0.45)';
    ctx.lineWidth = 1.4;
    for (const ry of [38, 66, 98]) {
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(mx, cy + sgn * (ry * 0.55), magW * 0.58 + ry * 0.55, ry * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Magnet body (polarity = +1 → S left, N right; polarity = -1 → N left, S right)
    const leftIsN = polarity === -1;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.roundRect(mx - magW / 2 + 2, cy - magH / 2 + 3, magW, magH, 5);
    ctx.fill();

    ctx.fillStyle = leftIsN ? '#dc2626' : '#2563eb';
    ctx.beginPath();
    ctx.roundRect(mx - magW / 2, cy - magH / 2, magW / 2, magH, [5, 0, 0, 5]);
    ctx.fill();

    ctx.fillStyle = leftIsN ? '#2563eb' : '#dc2626';
    ctx.beginPath();
    ctx.roundRect(mx, cy - magH / 2, magW / 2, magH, [0, 5, 5, 0]);
    ctx.fill();

    ctx.strokeStyle = dragging ? '#fbbf24' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = dragging ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.roundRect(mx - magW / 2, cy - magH / 2, magW, magH, 5);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(leftIsN ? 'N' : 'S', mx - magW * 0.25, cy + 0.5);
    ctx.fillText(leftIsN ? 'S' : 'N', mx + magW * 0.25, cy + 0.5);

    // Drag prompt badge below magnet when still
    if (!dragging && Math.abs(magV) < 0.05) {
      ctx.fillStyle = muted;
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('◀ DRAG MAGNET ▶', mx, cy + magH * 0.5 + 18);
    }

    // 4. Front half of coil windings (in front of magnet!) + animated current arrows
    const emfActive = Math.abs(emf) > 0.08;
    const coilStroke = emfActive ? (emf > 0 ? '#38bdf8' : '#f59e0b') : (isLight ? '#d97706' : '#ea580c');
    ctx.strokeStyle = coilStroke;
    ctx.lineWidth = 4.2;
    for (let i = 0; i < nLoops; i++) {
      const lx = coilX - coilW / 2 + (i + 0.5) * loopSpacing;
      ctx.beginPath();
      ctx.ellipse(lx, cy, 8, coilH * 0.5, 0, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();

      // Animated current arrowheads along front windings
      if (emfActive && i % 2 === 0) {
        const dir = emf > 0 ? -1 : 1; // direction along front winding
        const frac = (((currentPhase * dir) % 1) + 1) % 1;
        const ay = cy - coilH * 0.36 + frac * coilH * 0.72;
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(lx + 8, ay + dir * 5.5);
        ctx.lineTo(lx + 3.5, ay - dir * 3.5);
        ctx.lineTo(lx + 12.5, ay - dir * 3.5);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 5. Visual Lenz's Law: induced N/S pole badges on coil ends + opposing magnetic force arrow!
    if (emfActive) {
      // Induced magnetic field of coil opposes the change in flux (dΦ/dt).
      // Since emf = -d(NΦ)/dt, emf > 0 means coil produces B pointing RIGHT (+x) → induced N on RIGHT, S on LEFT!
      const rightIsN = emf > 0;
      const drawBadge = (bx: number, by: number, pole: 'N' | 'S') => {
        ctx.fillStyle = pole === 'N' ? '#dc2626' : '#2563eb';
        ctx.beginPath();
        ctx.roundRect(bx - 16, by - 12, 32, 24, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pole, bx, by + 0.5);
      };
      drawBadge(coilX - coilW / 2 - 22, cy - coilH * 0.5 - 6, rightIsN ? 'S' : 'N');
      drawBadge(coilX + coilW / 2 + 22, cy - coilH * 0.5 - 6, rightIsN ? 'N' : 'S');

      // Opposing Lenz force arrow on magnet (always opposes velocity magV!)
      if (Math.abs(magV) > 0.08) {
        const fDir = -Math.sign(magV);
        const fLen = Math.min(72, 22 + Math.abs(emf) * 14);
        const fy = cy - magH * 0.5 - 18;
        ctx.strokeStyle = '#22c55e';
        ctx.fillStyle = '#22c55e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(mx, fy);
        ctx.lineTo(mx + fDir * fLen, fy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(mx + fDir * (fLen + 7), fy);
        ctx.lineTo(mx + fDir * (fLen - 3), fy - 5.5);
        ctx.lineTo(mx + fDir * (fLen - 3), fy + 5.5);
        ctx.closePath();
        ctx.fill();

        ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('F_Lenz (opposes motion)', mx + fDir * fLen * 0.5, fy - 13);
      }
    }

    // Track rail line
    ctx.strokeStyle = border;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(28, cy + magH * 0.5 + 34);
    ctx.lineTo(cssW - 28, cy + magH * 0.5 + 34);
    ctx.stroke();
    ctx.setLineDash([]);

    // Keep flux referenced so linter is happy
    void flux;
  }

  function drawEddyScene(ctx: CanvasRenderingContext2D, isLight: boolean) {
    const bg = isLight ? '#f4f6fa' : '#0b1020';
    const ink = isLight ? '#0f172a' : '#f1f5f9';
    const muted = isLight ? '#475569' : '#94a3b8';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const topY = 98;
    const botY = cssH - 58;
    const tubeH = botY - topY;
    const tubeW = 54;

    tubes.forEach((t, idx) => {
      const cx = ((idx + 0.5) / 3) * cssW;
      const my = topY + 20 + t.y * (tubeH - 40);

      // Tube title
      ctx.fillStyle = ink;
      ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(t.name, cx, 66);
      ctx.fillStyle = muted;
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        t.mat === 'plastic' ? 'Insulator (σ = 0)' : t.mat === 'aluminium' ? 'Conductor (high σ)' : 'Best conductor (highest σ)',
        cx, 82
      );

      // Tube cylinder walls
      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.05)';
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(cx - tubeW / 2, topY, tubeW, tubeH, 8);
      ctx.fill();
      ctx.stroke();

      // Glowing eddy current rings in conducting tubes while magnet moves!
      if (t.dragK > 0 && t.v > 0.04 && !t.done) {
        const strength = Math.min(1, (t.dragK * t.v) / 2.2);
        for (const dy of [-26, 26]) {
          const ry = my + dy;
          if (ry < topY + 10 || ry > botY - 10) continue;
          ctx.save();
          ctx.strokeStyle = t.ringColor;
          ctx.globalAlpha = 0.35 + 0.65 * strength;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(cx, ry, tubeW * 0.46, 7, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        // Upward braking force arrow
        const fLen = Math.min(36, 10 + strength * 26);
        ctx.strokeStyle = '#22c55e';
        ctx.fillStyle = '#22c55e';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx + tubeW * 0.5 + 14, my + 8);
        ctx.lineTo(cx + tubeW * 0.5 + 14, my + 8 - fLen);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + tubeW * 0.5 + 14, my + 2 - fLen);
        ctx.lineTo(cx + tubeW * 0.5 + 9.5, my + 10 - fLen);
        ctx.lineTo(cx + tubeW * 0.5 + 18.5, my + 10 - fLen);
        ctx.closePath();
        ctx.fill();
      }

      // Falling bar magnet inside tube
      const mw = 22, mh = 34;
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.roundRect(cx - mw / 2, my - mh / 2, mw, mh / 2, [4, 4, 0, 0]);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect(cx - mw / 2, my, mw, mh / 2, [0, 0, 4, 4]);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('S', cx, my - mh * 0.25);
      ctx.fillText('N', cx, my + mh * 0.25);

      // Fall time & status readout under tube
      ctx.fillStyle = t.done ? '#22c55e' : ink;
      ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`t = ${t.time.toFixed(2)} s`, cx, botY + 22);
      ctx.fillStyle = muted;
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(t.done ? 'Landed' : eddyRunning ? `v = ${(t.v * 2.5).toFixed(2)} m/s` : 'Click to drop', cx, botY + 38);
    });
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
        const dt = Math.min(0.05, Math.max(0.004, (now - last) / 1000));
        last = now;

        if (!hidden && canvas) {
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

            if (mode === 'magnet') {
              const prevX = magX;
              if (dragging && targetX !== null) {
                magX += (targetX - magX) * Math.min(1, dt * 24);
              } else if (autoTarget) {
                const diff = autoTarget.x - magX;
                const step = Math.sign(diff) * autoTarget.speed * dt;
                if (Math.abs(diff) <= Math.abs(step)) {
                  magX = autoTarget.x;
                  autoTarget = null;
                } else {
                  magX += step;
                }
              }
              const rawV = (magX - prevX) / dt;
              magV = magV * 0.65 + rawV * 0.35;
              if (Math.abs(magV) < 0.008 && !dragging && !autoTarget) magV = 0;

              const { fluxLink, emf } = magnetFluxEmf(magX, magV, turns, polarity);
              const targetNeedle = Math.max(-1.18, Math.min(1.18, (emf / 3.5) * 1.15));
              needleAngle += (targetNeedle - needleAngle) * Math.min(1, dt * 14);
              currentPhase += dt * Math.min(4, Math.abs(emf) * 1.2);

              onSample?.({ flux: fluxLink, emf, x: magX, v: magV });
              drawMagnetScene(ctx, isLight, fluxLink, emf);
            } else {
              if (eddyRunning) {
                const gNorm = 2.6; // normalized gravity (1 tube length ≈ 1.2 m)
                let anyActive = false;
                for (const t of tubes) {
                  if (t.done) continue;
                  anyActive = true;
                  const a = gNorm - t.dragK * t.v;
                  t.v = Math.max(0, t.v + a * dt);
                  t.y += t.v * dt;
                  t.time += dt;
                  if (t.y >= 1) {
                    t.y = 1;
                    t.v = 0;
                    t.done = true;
                  }
                }
                if (!anyActive) eddyRunning = false;
              }
              drawEddyScene(ctx, isLight);
            }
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
    aria-label={mode === 'magnet'
      ? 'Interactive Faraday and Lenz law bench. Drag the bar magnet into and out of the coil.'
      : 'Eddy-current braking tubes. Click to drop magnets through plastic, aluminium, and copper tubes.'}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
  ></canvas>
</div>
