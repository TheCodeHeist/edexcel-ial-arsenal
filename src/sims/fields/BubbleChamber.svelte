<script lang="ts">
  /* Interactive 2D Charged-Particle Bubble Chamber & Mass Spectrometer:
     - 'orbit': Click-to-fire e⁻, p⁺, α simultaneously into a uniform B field (⊗ / ⊙) to compare curvature & radii (r = mv/BQ).
     - 'selector': Crossed E & B velocity selector feeding into a mass-spectrometer deflection chamber separating ¹²C⁺, ¹³C⁺, ¹⁴C⁺! */
  import { onMount } from 'svelte';
  import { frameReady } from '../../lib/perf';
  import type { ParticleId } from './lorentz';

  let {
    mode = 'orbit' as 'orbit' | 'selector',
    particle = 'electron' as ParticleId,
    vScale = 1.0,
    bScale = 1.0,
    eScale = 1.0,
    revB = false,
    playing = true,
    hidden = false,
  }: {
    mode: 'orbit' | 'selector';
    particle: ParticleId;
    vScale: number;
    bScale: number;
    eScale: number;
    revB?: boolean;
    playing: boolean;
    hidden?: boolean;
  } = $props();

  let canvas = $state<HTMLCanvasElement | null>(null);
  let wrap = $state<HTMLDivElement | null>(null);
  let cssW = $state(640);
  let cssH = $state(420);

  interface Track {
    id: number;
    label: string;
    color: string;
    qSign: 1 | -1;
    /** Visual curvature factor (∝ q/m scaled so e⁻, p⁺, α all fit nicely in the chamber) */
    qmVis: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    pts: [number, number][];
    alive: boolean;
    stage: 'selector' | 'chamber' | 'hit';
  }

  let nextId = 1;
  let tracks: Track[] = [];
  let spawnTimer = 0;

  const SPEC: Record<ParticleId, { label: string; color: string; qSign: 1 | -1; qmVis: number }> = {
    electron: { label: 'e⁻', color: '#38bdf8', qSign: -1, qmVis: 2.2 },
    proton: { label: 'p⁺', color: '#f87171', qSign: 1, qmVis: 1.0 },
    alpha: { label: 'α (He²⁺)', color: '#fbbf24', qSign: 1, qmVis: 0.5 }, // m/q = 2× proton → 2× larger radius!
  };

  export function fire(kind: ParticleId, startX?: number, startY?: number) {
    const s = SPEC[kind];
    const x0 = startX ?? 64;
    const y0 = startY ?? cssH * 0.5;
    const speedPx = 155 * vScale;
    tracks.push({
      id: nextId++,
      label: s.label,
      color: s.color,
      qSign: s.qSign,
      qmVis: s.qmVis,
      x: x0,
      y: y0,
      vx: speedPx,
      vy: 0,
      pts: [[x0, y0]],
      alive: true,
      stage: mode === 'selector' ? 'selector' : 'chamber',
    });
    if (tracks.length > 18) tracks.shift();
  }

  export function fireAll() {
    fire('electron');
    fire('proton');
    fire('alpha');
  }

  export function fireIsotopes() {
    // Launch ¹²C⁺, ¹³C⁺, ¹⁴C⁺ at the same speed into the velocity selector → mass spectrometer!
    const iso: [string, string, number][] = [
      ['¹²C⁺', '#38bdf8', 1.15],
      ['¹³C⁺', '#a78bfa', 1.06],
      ['¹⁴C⁺', '#fbbf24', 0.98],
    ];
    const y0 = cssH * 0.5;
    const speedPx = 165 * vScale;
    for (const [label, color, qmVis] of iso) {
      tracks.push({
        id: nextId++,
        label,
        color,
        qSign: 1,
        qmVis,
        x: 34,
        y: y0,
        vx: speedPx,
        vy: 0,
        pts: [[34, y0]],
        alive: true,
        stage: 'selector',
      });
    }
    if (tracks.length > 24) tracks.splice(0, tracks.length - 24);
  }

  export function clearTracks() {
    tracks = [];
  }

  function onPointerDown(e: PointerEvent) {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    if (mode === 'orbit') {
      fire(particle, Math.max(40, Math.min(cssW - 40, sx)), Math.max(40, Math.min(cssH - 40, sy)));
    } else {
      fireIsotopes();
    }
  }

  function drawBFieldSymbols(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number, isLight: boolean) {
    const col = isLight ? 'rgba(37,99,235,0.28)' : 'rgba(96,165,250,0.28)';
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 1.4;
    const step = 46;
    for (let x = x0 + 24; x < x1 - 12; x += step) {
      for (let y = y0 + 24; y < y1 - 12; y += step) {
        if (!revB) {
          // ⊗ into page
          ctx.beginPath();
          ctx.arc(x, y, 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x - 3.5, y - 3.5);
          ctx.lineTo(x + 3.5, y + 3.5);
          ctx.moveTo(x + 3.5, y - 3.5);
          ctx.lineTo(x - 3.5, y + 3.5);
          ctx.stroke();
        } else {
          // ⊙ out of page
          ctx.beginPath();
          ctx.arc(x, y, 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x, y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function draw(ctx: CanvasRenderingContext2D, isLight: boolean) {
    const bg = isLight ? '#f4f6fa' : '#0b1020';
    const ink = isLight ? '#0f172a' : '#f1f5f9';
    const muted = isLight ? '#475569' : '#94a3b8';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const slitX = cssW * 0.48;
    const slitY = cssH * 0.5;
    const slitGap = 24;

    if (mode === 'orbit') {
      drawBFieldSymbols(ctx, 24, cssW - 24, 24, cssH - 24, isLight);

      // Left particle gun nozzle
      ctx.fillStyle = isLight ? '#334155' : '#475569';
      ctx.beginPath();
      ctx.roundRect(14, cssH * 0.5 - 14, 38, 28, 6);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GUN', 33, cssH * 0.5);
    } else {
      // Velocity selector (left half) + Mass spec deflection chamber (right half)
      const plateYTop = cssH * 0.24;
      const plateYBot = cssH * 0.76;

      drawBFieldSymbols(ctx, 20, cssW - 20, 24, cssH - 24, isLight);

      // Top +V plate and bottom -V plate in selector region
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(36, plateYTop - 8, slitX - 54, 8);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(36, plateYBot, slitX - 54, 8);

      // E-field vertical arrows inside selector
      ctx.strokeStyle = isLight ? 'rgba(220,38,38,0.34)' : 'rgba(248,113,113,0.34)';
      ctx.lineWidth = 1.4;
      for (let x = 72; x < slitX - 30; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, plateYTop + 6);
        ctx.lineTo(x, plateYBot - 6);
        ctx.stroke();
      }

      // Collimating slit wall between selector and mass spec chamber
      ctx.fillStyle = isLight ? '#334155' : '#64748b';
      ctx.fillRect(slitX - 4, 20, 8, slitY - slitGap - 20);
      ctx.fillRect(slitX - 4, slitY + slitGap, 8, cssH - 20 - (slitY + slitGap));

      // Labels (placed along bottom so they stay clear of top HUD chips)
      ctx.fillStyle = muted;
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('VELOCITY SELECTOR (E ↓, B ⊗)', slitX * 0.5, cssH - 16);
      ctx.fillText('MASS SPECTROMETER (B only → r = mv/BQ)', slitX + (cssW - slitX) * 0.5, cssH - 16);

      ctx.fillStyle = '#f87171';
      ctx.fillText('+V plate', slitX * 0.5, plateYTop - 16);
      ctx.fillStyle = '#60a5fa';
      ctx.fillText('−V plate', slitX * 0.5, plateYBot + 20);
    }

    // Draw all particle tracks
    for (const tr of tracks) {
      if (tr.pts.length < 2) continue;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i < tr.pts.length; i++) {
        if (i === 0) ctx.moveTo(tr.pts[i][0], tr.pts[i][1]);
        else ctx.lineTo(tr.pts[i][0], tr.pts[i][1]);
      }
      ctx.stroke();

      // Particle head
      ctx.fillStyle = tr.color;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Label next to head
      ctx.fillStyle = ink;
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(tr.label, tr.x + 9, tr.y - 6);
    }
  }

  // Clear tracks when switching between orbit & selector modes
  let prevMode: 'orbit' | 'selector' | null = null;
  $effect(() => {
    const m = mode;
    if (prevMode !== null && m !== prevMode) {
      tracks = [];
      spawnTimer = 0;
    }
    prevMode = m;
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

    // Seed an initial demonstration immediately
    setTimeout(() => {
      if (mode === 'orbit') fireAll();
      else fireIsotopes();
    }, 60);

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const g = frameReady(now, last);
      if (g === 'go') {
        const dt = Math.min(0.04, Math.max(0.004, (now - last) / 1000));
        last = now;

        if (!hidden && canvas) {
          if (playing) {
            const slitX = cssW * 0.48;
            const slitY = cssH * 0.5;
            const slitGap = 24;
            const bDir = revB ? -1 : 1;

            // Auto-pulse in selector mode so the beam is always alive when tuning E and B
            if (mode === 'selector') {
              spawnTimer += dt;
              if (spawnTimer > 1.8) {
                spawnTimer = 0;
                fireIsotopes();
              }
            }

            // Integrate Lorentz force with sub-steps for crisp circular orbits
            const subSteps = 4;
            const h = dt / subSteps;
            for (const tr of tracks) {
              if (!tr.alive) continue;
              for (let s = 0; s < subSteps; s++) {
                // Magnetic force F_B = q (v × B). In screen coords (x right, y down, z into page = +1):
                // v × B_z = (vy * Bz, -vx * Bz). Multiply by qSign * qmVis * omega0.
                const omega = tr.qSign * tr.qmVis * bScale * bDir * 1.45;
                let ax = tr.vy * omega;
                let ay = -tr.vx * omega;

                if (mode === 'selector' && tr.stage === 'selector') {
                  // Electric field points DOWN (+y in screen coords): F_E = +q E downward
                  // Balanced when E = v B → a_E = +tr.qSign * tr.qmVis * eScale * 155 * 1.45
                  ay += tr.qSign * tr.qmVis * eScale * 155 * 1.45;
                }

                tr.vx += ax * h;
                tr.vy += ay * h;
                const prevX = tr.x;
                tr.x += tr.vx * h;
                tr.y += tr.vy * h;

                if (mode === 'selector' && tr.stage === 'selector' && prevX < slitX && tr.x >= slitX) {
                  if (Math.abs(tr.y - slitY) <= slitGap) {
                    tr.stage = 'chamber';
                  } else {
                    tr.x = slitX - 4;
                    tr.alive = false;
                    break;
                  }
                }
                if (mode === 'selector' && tr.stage === 'chamber' && tr.x < slitX + 4 && tr.vx < 0) {
                  // Hit the detector plate on the back of the slit wall!
                  tr.x = slitX + 4;
                  tr.alive = false;
                  tr.stage = 'hit';
                  break;
                }
                if (tr.x < 12 || tr.x > cssW - 12 || tr.y < 14 || tr.y > cssH - 14) {
                  tr.alive = false;
                  break;
                }
              }
              tr.pts.push([tr.x, tr.y]);
              if (tr.pts.length > 260) tr.pts.shift();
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
    style:cursor="crosshair"
    aria-label={mode === 'orbit'
      ? 'Interactive charged-particle bubble chamber. Click anywhere to fire a particle into the magnetic field.'
      : 'Interactive velocity selector and mass spectrometer. Adjust E and B to steer ions through the slit.'}
    onpointerdown={onPointerDown}
  ></canvas>
</div>
