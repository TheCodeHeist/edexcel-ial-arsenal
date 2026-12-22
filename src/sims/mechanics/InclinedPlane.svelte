<script lang="ts" module>
  export interface InclinedPrefs {
    mass: number;
    angleDeg: number;
    mu: number;
    pullForce: number;
    pullAngleDeg: number;
    pullRelativeTo: 'slope' | 'horizontal';
    distance: number;
    initialSpeed: number;
    showComponents: boolean;
  }

  export const INCLINED_PREFS: InclinedPrefs = {
    mass: 6,
    angleDeg: 30,
    mu: 0.25,
    pullForce: 45,
    pullAngleDeg: 15,
    pullRelativeTo: 'slope',
    distance: 6,
    initialSpeed: 0,
    showComponents: true,
  };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { SimControls } from '../../components/ui/drawer';
  import { watchNextPhone } from '../../lib/watchNextPhone';
  import Seg from '../../components/ui/Seg.svelte';
  import TopicLinks from './TopicLinks.svelte';
  import { deg2rad, fmt, fmtTrim, G, solveInclined } from './physics';

  let { prefs, hidden: off = false, stats = $bindable([]) }: {
    prefs: InclinedPrefs;
    hidden?: boolean;
    stats?: [string, string | number][];
  } = $props();

  let nextPhone = $state(false);
  const manualWorkspace = $derived(nextPhone && !off);
  onMount(() => watchNextPhone((active) => { nextPhone = active; }));

  const sol = $derived.by(() => solveInclined(prefs));

  const PRESETS = [
    { id: 'pull_up', label: 'Pull up rough slope', apply: () => Object.assign(prefs, { mass: 6, angleDeg: 30, mu: 0.25, pullForce: 45, pullAngleDeg: 15, pullRelativeTo: 'slope', distance: 6, initialSpeed: 0 }) },
    { id: 'limit', label: 'Limiting equilibrium (tan θ = μ)', apply: () => Object.assign(prefs, { mass: 5, angleDeg: 25, mu: 0.466, pullForce: 0, pullAngleDeg: 0, pullRelativeTo: 'slope', distance: 5, initialSpeed: 0 }) },
    { id: 'slide_dn', label: 'Sliding down', apply: () => Object.assign(prefs, { mass: 4, angleDeg: 35, mu: 0.2, pullForce: 0, pullAngleDeg: 0, pullRelativeTo: 'slope', distance: 8, initialSpeed: 0 }) },
    { id: 'horiz', label: 'Horizontal push', apply: () => Object.assign(prefs, { mass: 8, angleDeg: 28, mu: 0.3, pullForce: 60, pullAngleDeg: 0, pullRelativeTo: 'horizontal', distance: 5, initialSpeed: 0 }) },
    { id: 'decel', label: 'Projected up slope (u = 6)', apply: () => Object.assign(prefs, { mass: 5, angleDeg: 30, mu: 0.25, pullForce: 0, pullAngleDeg: 0, pullRelativeTo: 'slope', distance: 5, initialSpeed: 6 }) },
  ];

  // Animation state
  let playing = $state(false);
  let simT = $state(0);
  let rafId = 0;

  let paramSig = $derived(
    `${prefs.mass}:${prefs.angleDeg}:${prefs.mu}:${prefs.pullForce}:${prefs.pullAngleDeg}:${prefs.pullRelativeTo}:${prefs.distance}:${prefs.initialSpeed}`,
  );
  let prevSig = '';
  $effect(() => {
    if (paramSig !== prevSig) {
      prevSig = paramSig;
      simT = 0;
      playing = false;
    }
  });

  $effect(() => {
    if (off || !playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const tMax = Math.max(0.2, sol.travelTime);
      simT = Math.min(tMax, simT + dt);
      if (simT >= tMax - 1e-6) {
        playing = false;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  });

  function resetAnim() {
    playing = false;
    simT = 0;
  }

  $effect(() => {
    const labelA = sol.status === 'equilibrium' ? '0 (eq)' : `${fmt(sol.aUp, 2)} m s⁻²`;
    stats = [
      ['Normal R', `${fmt(sol.R, 2)} N`],
      ['Friction F', `${fmt(sol.frictionMag, 2)} N`],
      ['Accel a', labelA],
      ['v at d', `${fmt(sol.vEnd, 2)} m s⁻¹`],
    ];
  });

  /* ---------- SVG Geometry ---------- */
  const W = 680;
  const H = 315;
  const GND = 272;

  const diag = $derived.by(() => {
    const theta = sol.theta;
    const slopeLenPx = 430;
    const x0 = 110;
    const y0 = GND;
    const ux = Math.cos(theta);
    const uy = -Math.sin(theta); // screen y up is negative
    const nx = -Math.sin(theta); // outward normal
    const ny = -Math.cos(theta);

    const x1 = x0 + slopeLenPx * ux;
    const y1 = y0 + slopeLenPx * uy;

    // Position along slope in [0.22, 0.78] fraction of slopeLenPx
    const startFrac = sol.status === 'down' ? 0.76 : 0.24;
    const endFrac = sol.status === 'down' ? 0.24 : 0.76;
    let curDist = 0;
    if (sol.sActual > 1e-6 && sol.travelTime > 1e-6) {
      curDist = sol.dirSign === 1
        ? Math.min(sol.sActual, prefs.initialSpeed * simT + 0.5 * sol.aUp * simT * simT)
        : Math.min(sol.sActual, 0.5 * sol.aMag * simT * simT);
    }
    const progress = sol.sActual > 1e-6 ? Math.max(0, Math.min(1, curDist / sol.sActual)) : 0;
    const frac = startFrac + (endFrac - startFrac) * progress;

    const bh = 36;
    const bw = 54;
    const baseS = frac * slopeLenPx;
    const bx = x0 + baseS * ux + (bh / 2) * nx;
    const by = y0 + baseS * uy + (bh / 2) * ny;

    const fScale = 64 / Math.max(sol.w, sol.P, sol.R, 10);
    const vec = (dx: number, dy: number, cap = 96) => {
      const len = Math.hypot(dx, dy);
      if (len < 1e-3) return { x: bx, y: by, active: false };
      const k = Math.min(cap, Math.max(20, len * fScale)) / len;
      return { x: bx + dx * k, y: by + dy * k, active: true };
    };

    const weightTip = vec(0, sol.w, 86);
    const rTip = vec(sol.R * nx, sol.R * ny, 86);
    const wPerpTip = vec(-sol.wPerp * nx, -sol.wPerp * ny, 76);
    const wParTip = vec(-sol.wPar * ux, -sol.wPar * uy, 76);
    const fricTip = vec(sol.frictionSigned * ux, sol.frictionSigned * uy, 74);

    let pTip = { x: bx, y: by, active: false };
    if (sol.P > 0.1) {
      if (prefs.pullRelativeTo === 'slope') {
        const ang = deg2rad(prefs.pullAngleDeg);
        const dirX = Math.cos(ang) * ux + Math.sin(ang) * nx;
        const dirY = Math.cos(ang) * uy + Math.sin(ang) * ny;
        pTip = vec(sol.P * dirX, sol.P * dirY, 92);
      } else {
        pTip = vec(sol.P, 0, 92);
      }
    }

    const slopeCornerDeg = -prefs.angleDeg;
    return {
      x0, y0, x1, y1, bx, by, bw, bh, ux, uy, nx, ny,
      slopeCornerDeg, curDist, progress,
      weightTip, rTip, wPerpTip, wParTip, fricTip, pTip,
    };
  });

  const maxEnergy = $derived(
    Math.max(1, sol.wdPull + Math.max(0, 0.5 * sol.m * prefs.initialSpeed ** 2) + Math.max(0, -sol.deltaGPE), 10),
  );
  const kePct = $derived(Math.min(100, (Math.max(0, sol.deltaKE) / maxEnergy) * 100));
  const gpePct = $derived(Math.min(100, (Math.max(0, sol.deltaGPE) / maxEnergy) * 100));
  const fricPct = $derived(Math.min(100, (sol.wdFriction / maxEnergy) * 100));
</script>

<main class="layout mc-two" hidden={off} data-app-workspace-manual={manualWorkspace ? '' : undefined}>
  <section class="panel stage" aria-label="Inclined plane simulation">
    <div class="stage-head">
      <div class="label-chip">
        Inclined Plane, Friction &amp; Work–Energy
        <small>M1 · M2</small>
      </div>
      <div class="stage-tools">
        <button type="button" class="btn sm primary" disabled={sol.status === 'equilibrium'} onclick={() => { if (simT >= sol.travelTime - 1e-6) simT = 0; playing = !playing; }}>
          {playing ? 'Pause' : simT > 0 && simT < sol.travelTime - 1e-6 ? 'Resume' : 'Slide'}
        </button>
        <button type="button" class="btn sm" onclick={resetAnim}>Reset</button>
      </div>
    </div>

    <div class="mc-presets">
      <small>Presets</small>
      {#each PRESETS as pr (pr.id)}
        <button type="button" class="chip" onclick={pr.apply}>{pr.label}</button>
      {/each}
    </div>

    <div class="mc-board">
      <svg class="mc-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Particle on an inclined plane with force vectors">
        <defs>
          <marker id="mc-arr-w" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--redox)" /></marker>
          <marker id="mc-arr-n" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--good)" /></marker>
          <marker id="mc-arr-f" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--amph)" /></marker>
          <marker id="mc-arr-p" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--accent)" /></marker>
          <marker id="mc-arr-c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--cond)" /></marker>
        </defs>

        <!-- Ground & slope wedge -->
        <line class="axis" x1="36" y1={GND} x2={W - 36} y2={GND} />
        <polygon class="surface" points={`${diag.x0},${diag.y0} ${diag.x1},${diag.y1} ${diag.x1},${GND}`} />
        <!-- Angle arc -->
        {#if prefs.angleDeg > 2}
          {@const rArc = 52}
          <path
            d={`M${diag.x0 + rArc},${GND} A${rArc} ${rArc} 0 0 0 ${(diag.x0 + rArc * Math.cos(sol.theta)).toFixed(1)},${(GND - rArc * Math.sin(sol.theta)).toFixed(1)}`}
            fill="none" stroke="var(--ink)" stroke-opacity=".55" stroke-width="1.6"
          />
          <text class="tick-t" x={diag.x0 + 62} y={GND - 10}>{prefs.angleDeg}°</text>
        {/if}

        <!-- Rotating block -->
        <g transform={`translate(${diag.bx.toFixed(1)}, ${diag.by.toFixed(1)}) rotate(${diag.slopeCornerDeg})`}>
          <rect class="block" x={-diag.bw / 2} y={-diag.bh / 2} width={diag.bw} height={diag.bh} rx="4" />
          <text x="0" y="4" text-anchor="middle" font-family="var(--f-mono)" font-weight="700" font-size="12" fill="var(--ink)">{fmtTrim(sol.m, 1)} kg</text>
        </g>

        <!-- Optional weight components -->
        {#if prefs.showComponents}
          <line x1={diag.bx} y1={diag.by} x2={diag.wPerpTip.x} y2={diag.wPerpTip.y} stroke="var(--cond)" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#mc-arr-c)" />
          <text class="flab" x={diag.wPerpTip.x + 8} y={diag.wPerpTip.y + 8} fill="var(--cond)">mg cos θ</text>
          <line x1={diag.bx} y1={diag.by} x2={diag.wParTip.x} y2={diag.wParTip.y} stroke="var(--cond)" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#mc-arr-c)" />
          <text class="flab" x={diag.wParTip.x - 10} y={diag.wParTip.y - 6} text-anchor="end" fill="var(--cond)">mg sin θ</text>
        {/if}

        <!-- Weight mg -->
        <line x1={diag.bx} y1={diag.by} x2={diag.weightTip.x} y2={diag.weightTip.y} stroke="var(--redox)" stroke-width="2.5" marker-end="url(#mc-arr-w)" />
        <text class="flab" x={diag.weightTip.x} y={diag.weightTip.y + 15} text-anchor="middle" fill="var(--redox)">mg = {fmt(sol.w, 1)} N</text>

        <!-- Normal reaction R -->
        {#if diag.rTip.active}
          <line x1={diag.bx} y1={diag.by} x2={diag.rTip.x} y2={diag.rTip.y} stroke="var(--good)" stroke-width="2.5" marker-end="url(#mc-arr-n)" />
          <text class="flab" x={diag.rTip.x - 8} y={diag.rTip.y - 8} text-anchor="end" fill="var(--good)">R = {fmt(sol.R, 1)} N</text>
        {/if}

        <!-- Friction F -->
        {#if diag.fricTip.active}
          <line x1={diag.bx} y1={diag.by} x2={diag.fricTip.x} y2={diag.fricTip.y} stroke="var(--amph)" stroke-width="2.5" marker-end="url(#mc-arr-f)" />
          <text class="flab" x={diag.fricTip.x + (sol.frictionSigned >= 0 ? 6 : -6)} y={diag.fricTip.y - 10} text-anchor={sol.frictionSigned >= 0 ? 'start' : 'end'} fill="var(--amph)">F = {fmt(sol.frictionMag, 1)} N</text>
        {/if}

        <!-- Applied Force P -->
        {#if diag.pTip.active}
          <line x1={diag.bx} y1={diag.by} x2={diag.pTip.x} y2={diag.pTip.y} stroke="var(--accent)" stroke-width="2.6" marker-end="url(#mc-arr-p)" />
          <text class="flab" x={diag.pTip.x + 8} y={diag.pTip.y - 8} fill="var(--accent)">P = {fmt(sol.P, 1)} N</text>
        {/if}

        <!-- HUD readout top-left -->
        <text class="tick-t" x="18" y="24">
          {sol.status === 'equilibrium' ? 'Equilibrium (a = 0)' : `s = ${fmt(diag.curDist, 2)} m / ${fmtTrim(sol.sActual, 2)} m · a = ${fmt(sol.aUp, 2)} m s⁻²`}
        </text>
      </svg>

      <div class="mc-key">
        <span><i class="k weight"></i> Weight mg</span>
        <span><i class="k norm"></i> Reaction R</span>
        <span><i class="k fric"></i> Friction F (F_max = {fmt(sol.fMax, 1)} N)</span>
        <span><i class="k pull"></i> Applied P</span>
        {#if prefs.showComponents}<span><i class="k vel"></i> Parallel / perp components</span>{/if}
      </div>
    </div>

    <div class="mc-card" style="margin-top:12px">
      <h3>Edexcel Working (g = {G})</h3>
      <ul class="mc-work">
        <li><b>⊥ Plane</b><span>R = mg cos {prefs.angleDeg}° {sol.pPerp >= 0 ? '−' : '+'} {fmt(Math.abs(sol.pPerp), 2)} = {fmt(sol.R, 2)} N{sol.liftsOff ? ' (lifts off!)' : ''}</span></li>
        <li><b>Friction</b><span>F_max = μR = {fmtTrim(prefs.mu, 3)} × {fmt(sol.R, 2)} = {fmt(sol.fMax, 2)} N (limiting angle tan⁻¹ μ = {fmt(sol.limitingAngleDeg, 1)}°)</span></li>
        <li><b>∥ N2L</b><span>{fmt(sol.pPar, 2)} − {fmt(sol.wPar, 2)} {sol.frictionSigned >= 0 ? '+' : '−'} {fmt(sol.frictionMag, 2)} = {sol.m}a → a = {fmt(sol.aUp, 3)} m s⁻²</span></li>
        <li><b>Energy (M2)</b><span>Over d = {fmt(sol.sActual, 2)} m: W_P ({fmt(sol.wdPull, 1)} J) − W_F ({fmt(sol.wdFriction, 1)} J) = ΔKE ({fmt(sol.deltaKE, 1)} J) + ΔGPE ({fmt(sol.deltaGPE, 1)} J)</span></li>
      </ul>

      <div class="mc-ebars" aria-label="Energy breakdown bar">
        <i class="ke" style={`width:${kePct}%`} title={`ΔKE ${fmt(sol.deltaKE, 1)} J`}></i>
        <i class="gpe" style={`width:${gpePct}%`} title={`ΔGPE ${fmt(sol.deltaGPE, 1)} J`}></i>
        <i class="lost" style={`width:${fricPct}%`} title={`Friction loss ${fmt(sol.wdFriction, 1)} J`}></i>
      </div>

      <div class="mc-verdict {sol.liftsOff ? 'bad' : sol.status === 'equilibrium' ? 'ok' : 'warn'}">
        <span class="mc-pill {sol.liftsOff ? 'bad' : sol.status === 'equilibrium' ? 'ok' : 'warn'}">
          {sol.liftsOff ? 'Leaves slope' : sol.status === 'equilibrium' ? (sol.limiting ? 'Limiting equilibrium' : 'In equilibrium') : sol.status === 'down' ? 'Slides down slope' : sol.status === 'decel_up' ? 'Decelerating up' : 'Accelerates up'}
        </span>
        <span>
          {#if sol.liftsOff}
            Perpendicular component P⊥ &gt; mg cos θ, so contact breaks (R = 0).
          {:else if sol.status === 'equilibrium'}
            |Net drive| = {fmt(Math.abs(sol.drive), 2)} N ≤ μR = {fmt(sol.fMax, 2)} N, so F = {fmt(sol.frictionMag, 2)} N balances the particle.
          {:else}
            Moves {sol.dirSign > 0 ? 'up' : 'down'} the plane; reaches {fmt(sol.vEnd, 2)} m s⁻¹ after {fmt(sol.sActual, 2)} m (P_inst = {fmt(sol.powerEnd, 1)} W).
          {/if}
        </span>
      </div>
    </div>
  </section>

  {#if !manualWorkspace}{@render controls()}{/if}
</main>

{#if manualWorkspace}
  <SimControls scope="mechanics:inclined" labClass="mc-two">{@render controls()}</SimControls>
{/if}

{#snippet controls()}
  <aside class="panel side" aria-label="Inclined plane controls">
    <div class="ph"><h2>Controls</h2></div>
    <div class="ctls">
      <label class="ctl">
        <span class="ctl-l">Angle θ <b>{prefs.angleDeg}°</b></span>
        <input class="slider" type="range" min="5" max="65" step="1" bind:value={prefs.angleDeg} />
      </label>
      <label class="ctl">
        <span class="ctl-l">Friction μ <b>{fmtTrim(prefs.mu, 2)}</b></span>
        <input class="slider" type="range" min="0" max="1" step="0.02" bind:value={prefs.mu} />
      </label>
      <label class="ctl">
        <span class="ctl-l">Applied force P <b>{prefs.pullForce} N</b></span>
        <input class="slider" type="range" min="0" max="120" step="1" bind:value={prefs.pullForce} />
      </label>

      <div class="ctl">
        <span class="ctl-l">Direction of P</span>
        <Seg label="Force direction" options={[['slope', 'α to slope'], ['horizontal', 'Horizontal']] as const} bind:value={prefs.pullRelativeTo} />
      </div>

      {#if prefs.pullRelativeTo === 'slope'}
        <label class="ctl">
          <span class="ctl-l">Pull angle α above slope <b>{prefs.pullAngleDeg}°</b></span>
          <input class="slider" type="range" min="-30" max="60" step="1" bind:value={prefs.pullAngleDeg} />
        </label>
      {/if}

      <div class="row2">
        <label class="ctl"><span class="ctl-l">Mass (kg)</span><input class="inp" type="number" min="0.5" step="0.5" bind:value={prefs.mass} /></label>
        <label class="ctl"><span class="ctl-l">Distance d (m)</span><input class="inp" type="number" min="1" step="0.5" bind:value={prefs.distance} /></label>
      </div>
      <label class="ctl">
        <span class="ctl-l">Initial speed up slope u (m s⁻¹)</span>
        <input class="inp" type="number" min="0" step="0.5" bind:value={prefs.initialSpeed} />
      </label>

      <label class="sb-quiz" style="margin-left:0">
        <input type="checkbox" bind:checked={prefs.showComponents} />
        Show mg sin θ &amp; mg cos θ components
      </label>

      <p class="why">
        Remember F ≤ μR applies at rest or in limiting equilibrium; only once sliding begins does friction equal μR opposing the velocity.
      </p>
    </div>

    <TopicLinks items={[
      { id: 'M1.4.1', label: 'Newton’s laws' },
      { id: 'M1.4.4', label: 'Friction moving' },
      { id: 'M1.5.1', label: 'Resolving' },
      { id: 'M1.5.3', label: 'Friction eqm' },
      { id: 'M2.3.1', label: 'Work & energy' },
    ]} />
  </aside>
{/snippet}
