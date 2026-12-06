<script lang="ts">
  /* Interactive Motor Effect canvas:
     - 'catapult': 2D superposition of uniform magnet B + circular wire B → classic catapult field + Fleming's Left-Hand Rule.
       Drag the wire directly or press Release to watch it accelerate under F = BIL!
     - 'dcmotor': Live DC motor cross-section with split-ring commutator. Toggle commutator OFF to watch the coil stall/oscillate! */
  import { onMount } from 'svelte';
  import { frameReady } from '../../lib/perf';

  let {
    view = 'catapult' as 'catapult' | 'dcmotor',
    B = 0.5,
    I = 4.0,
    revI = false,
    revB = false,
    commutator = true,
    hidden = false,
  }: {
    view: 'catapult' | 'dcmotor';
    B: number;
    I: number;
    revI: boolean;
    revB: boolean;
    commutator: boolean;
    hidden?: boolean;
  } = $props();

  let canvas = $state<HTMLCanvasElement | null>(null);
  let wrap = $state<HTMLDivElement | null>(null);
  let cssW = $state(640);
  let cssH = $state(420);
  let hoverCursor = $state<'default' | 'grab' | 'grabbing'>('default');

  // ---- Catapult wire state (world coords: x in [-4, 4], y in [-2.6, 2.6]) ----
  let wireX = 0;
  let wireY = 0;
  let wireVy = 0;
  let wireFree = false;
  let dragWire = false;

  // ---- DC motor state ----
  let motorTheta = 0.35; // radians (0 = horizontal coil, max torque; π/2 = vertical)
  let motorOmega = 1.6;
  let motorPlaying = true;
  let dragCoil = false;

  export function releaseWire() {
    wireVy = 0;
    wireFree = true;
  }
  export function resetWire() {
    wireFree = false;
    wireX = 0;
    wireY = 0;
    wireVy = 0;
  }
  export function toggleMotorPlay() {
    motorPlaying = !motorPlaying;
    return motorPlaying;
  }
  export function kickMotor() {
    motorTheta = 0.25;
    motorOmega = 2.4;
    motorPlaying = true;
  }

  const WORLD_X = 4.0;
  const WORLD_Y = $derived((WORLD_X * cssH) / Math.max(1, cssW));
  const toScreen = (wx: number, wy: number): [number, number] => [
    ((wx + WORLD_X) / (2 * WORLD_X)) * cssW,
    ((WORLD_Y - wy) / (2 * WORLD_Y)) * cssH,
  ];
  const toWorld = (sx: number, sy: number): [number, number] => [
    (sx / Math.max(1, cssW)) * (2 * WORLD_X) - WORLD_X,
    WORLD_Y - (sy / Math.max(1, cssH)) * (2 * WORLD_Y),
  ];

  /** Vector field B = B_uniform + B_wire (superposition for catapult field). */
  function evalCatapultB(wx: number, wy: number) {
    const bSign = revB ? -1 : 1; // +1: N on left (-x) → B points right (+x)
    const iSign = revI ? -1 : 1; // +1: current INTO page (⊗) → clockwise B around wire
    const bx0 = bSign * B;
    const dx = wx - wireX;
    const dy = wy - wireY;
    const r2 = dx * dx + dy * dy + 0.08;
    // Current INTO page (-z): B = (I × r)/r² → (+y, -x) in right-handed (x right, y up, z out)
    const k = 0.14 * I * iSign;
    const bx = bx0 + (k * dy) / r2;
    const by = (-k * dx) / r2;
    return { bx, by, mag: Math.hypot(bx, by) };
  }

  function onPointerDown(e: PointerEvent) {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const [wx, wy] = toWorld(e.clientX - r.left, e.clientY - r.top);
    if (view === 'catapult') {
      if (Math.hypot(wx - wireX, wy - wireY) < 0.65) {
        dragWire = true;
        wireFree = false;
        wireVy = 0;
        hoverCursor = 'grabbing';
        canvas.setPointerCapture(e.pointerId);
      }
    } else {
      if (Math.hypot(wx, wy) < 2.2) {
        dragCoil = true;
        motorOmega = 0;
        hoverCursor = 'grabbing';
        canvas.setPointerCapture(e.pointerId);
      }
    }
  }

  function onPointerMove(e: PointerEvent) {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const [wx, wy] = toWorld(e.clientX - r.left, e.clientY - r.top);
    if (view === 'catapult') {
      if (!dragWire) {
        hoverCursor = Math.hypot(wx - wireX, wy - wireY) < 0.65 ? 'grab' : 'default';
        return;
      }
      wireX = Math.max(-2.1, Math.min(2.1, wx));
      wireY = Math.max(-WORLD_Y + 0.5, Math.min(WORLD_Y - 0.5, wy));
    } else {
      if (!dragCoil) {
        hoverCursor = Math.hypot(wx, wy) < 2.2 ? 'grab' : 'default';
        return;
      }
      motorTheta = Math.atan2(wy, wx);
    }
  }

  function onPointerUp(e: PointerEvent) {
    if ((dragWire || dragCoil) && canvas?.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    dragWire = false;
    dragCoil = false;
    hoverCursor = 'default';
  }

  function drawPoles(ctx: CanvasRenderingContext2D, isLight: boolean) {
    const bSign = revB ? -1 : 1;
    const poleW = Math.min(72, cssW * 0.11);
    const poleH = cssH * 0.66;
    const topY = (cssH - poleH) / 2;

    // Left pole
    const leftIsN = bSign === 1;
    ctx.fillStyle = leftIsN ? '#dc2626' : '#2563eb';
    ctx.beginPath();
    ctx.roundRect(14, topY, poleW, poleH, 8);
    ctx.fill();

    // Right pole
    ctx.fillStyle = leftIsN ? '#2563eb' : '#dc2626';
    ctx.beginPath();
    ctx.roundRect(cssW - 14 - poleW, topY, poleW, poleH, 8);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(leftIsN ? 'N' : 'S', 14 + poleW / 2, cssH / 2);
    ctx.fillText(leftIsN ? 'S' : 'N', cssW - 14 - poleW / 2, cssH / 2);
    void isLight;
  }

  function drawCatapult(ctx: CanvasRenderingContext2D, isLight: boolean) {
    const bg = isLight ? '#f4f6fa' : '#0b1020';
    const lineCol = isLight ? 'rgba(37,99,235,0.72)' : 'rgba(96,165,250,0.72)';
    const arrowCol = isLight ? '#1d4ed8' : '#93c5fd';
    const muted = isLight ? '#475569' : '#94a3b8';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    // Trace superimposed field lines starting from the North pole face across the gap
    const bSign = revB ? -1 : 1;
    const startX = -bSign * 2.85;
    const nLines = 13;
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.75;

    for (let k = 0; k < nLines; k++) {
      const y0 = -WORLD_Y * 0.72 + (k / (nLines - 1)) * (WORLD_Y * 1.44);
      const pts: [number, number][] = [[startX, y0]];
      let x = startX, y = y0;
      const ds = 0.085;
      for (let step = 0; step < 120; step++) {
        const f1 = evalCatapultB(x, y);
        if (f1.mag < 1e-4) break;
        const mx = x + (f1.bx / f1.mag) * ds * 0.5;
        const my = y + (f1.by / f1.mag) * ds * 0.5;
        const f2 = evalCatapultB(mx, my);
        if (f2.mag < 1e-4) break;
        x += (f2.bx / f2.mag) * ds;
        y += (f2.by / f2.mag) * ds;
        pts.push([x, y]);
        if (Math.abs(x) > 3.1 || Math.abs(y) > WORLD_Y + 0.3) break;
        if (Math.hypot(x - wireX, y - wireY) < 0.24) break;
      }

      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const [sx, sy] = toScreen(pts[i][0], pts[i][1]);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      // Midpoint directional arrow
      const mid = Math.floor(pts.length * 0.5);
      if (mid > 1 && mid < pts.length - 1) {
        const [ax, ay] = toScreen(pts[mid][0], pts[mid][1]);
        const [bx, by] = toScreen(pts[mid + 1][0], pts[mid + 1][1]);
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

    drawPoles(ctx, isLight);

    // Draw wire cross-section
    const [wx, wy] = toScreen(wireX, wireY);
    const iSign = revI ? -1 : 1; // +1 = INTO page (⊗), -1 = OUT of page (⊙)
    // Fleming's Left-Hand Rule: F = I × B.
    // B = (bSign, 0, 0), I = (0, 0, -iSign) → I × B = (0, -iSign * bSign, 0) in (x right, y up, z out)
    const fDirY = -iSign * bSign; // +1 = UP (+y), -1 = DOWN (-y)
    const fMag = B * I;
    const fPx = Math.min(110, 28 + fMag * 12);

    // Net Force arrow F (green)
    ctx.strokeStyle = '#22c55e';
    ctx.fillStyle = '#22c55e';
    ctx.lineWidth = 3.5;
    const fyEnd = wy - fDirY * fPx;
    ctx.beginPath();
    ctx.moveTo(wx, wy - fDirY * 22);
    ctx.lineTo(wx, fyEnd);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx, fyEnd - fDirY * 10);
    ctx.lineTo(wx - 7, fyEnd + fDirY * 3);
    ctx.lineTo(wx + 7, fyEnd + fDirY * 3);
    ctx.closePath();
    ctx.fill();

    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`Force F (${fDirY > 0 ? 'UP' : 'DOWN'})`, wx + 14, fyEnd + fDirY * 6);

    // Wire copper disc
    ctx.fillStyle = '#ea580c';
    ctx.strokeStyle = dragWire ? '#fbbf24' : '#fde68a';
    ctx.lineWidth = dragWire ? 3 : 2;
    ctx.beginPath();
    ctx.arc(wx, wy, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // ⊗ (into page) or ⊙ (out of page) symbol
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    if (iSign > 0) {
      ctx.beginPath();
      ctx.moveTo(wx - 7, wy - 7);
      ctx.lineTo(wx + 7, wy + 7);
      ctx.moveTo(wx + 7, wy - 7);
      ctx.lineTo(wx - 7, wy + 7);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(wx, wy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = muted;
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(iSign > 0 ? 'I into page (⊗) · drag wire' : 'I out of page (⊙) · drag wire', wx, wy + 34);
  }

  function drawDcMotor(ctx: CanvasRenderingContext2D, isLight: boolean) {
    const bg = isLight ? '#f4f6fa' : '#0b1020';
    const ink = isLight ? '#0f172a' : '#f1f5f9';
    const muted = isLight ? '#475569' : '#94a3b8';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const bSign = revB ? -1 : 1;
    // Uniform horizontal B-field lines
    ctx.strokeStyle = isLight ? 'rgba(37,99,235,0.34)' : 'rgba(96,165,250,0.34)';
    ctx.lineWidth = 1.5;
    for (let k = -3; k <= 3; k++) {
      const y = cssH / 2 + k * 36;
      ctx.beginPath();
      ctx.moveTo(94, y);
      ctx.lineTo(cssW - 94, y);
      ctx.stroke();
      // Arrowhead
      const ax = cssW / 2 + bSign * 85;
      ctx.fillStyle = isLight ? '#2563eb' : '#60a5fa';
      ctx.beginPath();
      ctx.moveTo(ax + bSign * 5, y);
      ctx.lineTo(ax - bSign * 4, y - 3.5);
      ctx.lineTo(ax - bSign * 4, y + 3.5);
      ctx.closePath();
      ctx.fill();
    }

    drawPoles(ctx, isLight);

    const cx = cssW / 2;
    const cy = cssH / 2;
    const armR = Math.min(126, cssH * 0.30);

    // Coil crossbar connecting arm A and arm B
    const ax = cx + armR * Math.cos(motorTheta);
    const ay = cy - armR * Math.sin(motorTheta);
    const bx = cx - armR * Math.cos(motorTheta);
    const by = cy + armR * Math.sin(motorTheta);

    ctx.strokeStyle = isLight ? '#94a3b8' : '#64748b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    // Split-ring commutator in centre!
    const commR = 26;
    ctx.lineWidth = 6;
    if (commutator) {
      // Two insulated half-rings rotating with the coil
      ctx.strokeStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(cx, cy, commR, -motorTheta - 1.35, -motorTheta + 1.35);
      ctx.stroke();
      ctx.strokeStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(cx, cy, commR, -motorTheta + Math.PI - 1.35, -motorTheta + Math.PI + 1.35);
      ctx.stroke();
    } else {
      // No commutator: solid continuous ring (current never flips!)
      ctx.strokeStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, cy, commR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Stationary carbon brushes on left & right of commutator
    ctx.fillStyle = isLight ? '#334155' : '#cbd5e1';
    ctx.fillRect(cx - commR - 14, cy - 7, 11, 14);
    ctx.fillRect(cx + commR + 3, cy - 7, 11, 14);

    // Current sign in arm A:
    // With commutator ON: whichever arm is on the RIGHT side carries +iBase, whichever is on the LEFT carries -iBase!
    const iBase = revI ? -1 : 1;
    const armAInPage = commutator ? (Math.cos(motorTheta) >= 0 ? iBase : -iBase) : iBase;
    const armBInPage = -armAInPage;

    // Forces on arm A and arm B: F_y = -iInPage * bSign
    const fA = -armAInPage * bSign;
    const fB = -armBInPage * bSign;
    const fLen = Math.min(72, 24 + B * I * 8);

    const drawArm = (px: number, py: number, inPage: number, fDir: number, tag: string) => {
      // Force arrow
      ctx.strokeStyle = '#22c55e';
      ctx.fillStyle = '#22c55e';
      ctx.lineWidth = 3;
      const fy = py - fDir * fLen;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, fy);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px, fy - fDir * 8);
      ctx.lineTo(px - 6, fy + fDir * 3);
      ctx.lineTo(px + 6, fy + fDir * 3);
      ctx.closePath();
      ctx.fill();

      // Wire conductor disc
      ctx.fillStyle = tag === 'A' ? '#ea580c' : '#d97706';
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      if (inPage > 0) {
        ctx.beginPath();
        ctx.moveTo(px - 5.5, py - 5.5);
        ctx.lineTo(px + 5.5, py + 5.5);
        ctx.moveTo(px + 5.5, py - 5.5);
        ctx.lineTo(px - 5.5, py + 5.5);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    drawArm(ax, ay, armAInPage, fA, 'A');
    drawArm(bx, by, armBInPage, fB, 'B');

    // Status caption at bottom
    ctx.fillStyle = ink;
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      commutator
        ? 'Split-ring commutator ON → current flips every 180° → continuous rotation!'
        : 'Split-ring commutator OFF → torque reverses past vertical → coil oscillates & stalls!',
      cx,
      cssH - 22
    );
    void muted;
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

            if (view === 'catapult') {
              if (wireFree && !dragWire) {
                const bSign = revB ? -1 : 1;
                const iSign = revI ? -1 : 1;
                const fDirY = -iSign * bSign;
                const acc = fDirY * B * I * 1.1;
                wireVy += acc * dt;
                wireY += wireVy * dt;
                const lim = WORLD_Y - 0.45;
                if (wireY > lim) { wireY = lim; wireVy = 0; }
                if (wireY < -lim) { wireY = -lim; wireVy = 0; }
              }
              drawCatapult(ctx, isLight);
            } else {
              if (motorPlaying && !dragCoil) {
                const bSign = revB ? -1 : 1;
                const iBase = revI ? -1 : 1;
                const armAInPage = commutator ? (Math.cos(motorTheta) >= 0 ? iBase : -iBase) : iBase;
                // Torque τ = 2 * r * F_y * cos(θ)
                const fDir = -armAInPage * bSign;
                const torque = fDir * B * I * 1.45 * Math.cos(motorTheta);
                const damping = 0.85 * motorOmega;
                motorOmega += (torque - damping) * dt;
                motorTheta += motorOmega * dt;
              }
              drawDcMotor(ctx, isLight);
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
    aria-label={view === 'catapult'
      ? 'Interactive catapult field showing superposition of wire and magnet fields. Drag the wire or release it.'
      : 'Interactive DC motor cross-section with split-ring commutator. Drag the coil or toggle the commutator.'}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
  ></canvas>
</div>
