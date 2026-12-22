<script lang="ts" module>
  export interface PulleyPrefs {
    setup: 'atwood' | 'table' | 'slope';
    m1: number;
    m2: number;
    mu: number;
    angleDeg: number;
    dropHeight: number;
  }

  export const PULLEY_PREFS: PulleyPrefs = {
    setup: 'slope',
    m1: 3,
    m2: 5,
    mu: 0.25,
    angleDeg: 30,
    dropHeight: 1.8,
  };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { SimControls } from '../../components/ui/drawer';
  import { watchNextPhone } from '../../lib/watchNextPhone';
  import Seg from '../../components/ui/Seg.svelte';
  import TopicLinks from './TopicLinks.svelte';
  import { fmt, fmtTrim, G, solvePulley } from './physics';

  let { prefs, hidden: off = false, stats = $bindable([]) }: {
    prefs: PulleyPrefs;
    hidden?: boolean;
    stats?: [string, string | number][];
  } = $props();

  let nextPhone = $state(false);
  const manualWorkspace = $derived(nextPhone && !off);
  onMount(() => watchNextPhone((active) => { nextPhone = active; }));

  const sol = $derived.by(() => solvePulley(prefs));

  const SETUP_OPTS = [
    ['atwood', 'Vertical Atwood'],
    ['table', 'Rough Table'],
    ['slope', 'Rough Slope'],
  ] as const;

  let playing = $state(false);
  let simT = $state(0);
  let rafId = 0;

  const sig = $derived(`${prefs.setup}:${prefs.m1}:${prefs.m2}:${prefs.mu}:${prefs.angleDeg}:${prefs.dropHeight}`);
  let prevSig = '';
  $effect(() => {
    if (sig !== prevSig) {
      prevSig = sig;
      playing = false;
      simT = 0;
    }
  });

  const totalAnimT = $derived(
    sol.motion === 'rest'
      ? 0
      : sol.motion === 'm2_down'
      ? sol.tImpact + (Number.isFinite(sol.tExtraAfterSlack) ? Math.min(2.5, sol.tExtraAfterSlack) : 0)
      : sol.tImpact,
  );

  $effect(() => {
    if (off || !playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      simT = Math.min(totalAnimT, simT + dt);
      if (simT >= totalAnimT - 1e-6) {
        playing = false;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  });

  // Compute live displacement & string slack phase from simT
  const anim = $derived.by(() => {
    if (sol.motion === 'rest') return { s1: 0, s2: 0, slack: false, v: 0 };
    if (simT <= sol.tImpact) {
      const s = 0.5 * sol.a * simT * simT;
      return {
        s1: sol.motion === 'm2_down' ? s : -s,
        s2: sol.motion === 'm2_down' ? s : -s,
        slack: false,
        v: sol.a * simT,
      };
    }
    const tau = simT - sol.tImpact;
    const vNow = Math.max(0, sol.vImpact - sol.aAfterImpact * tau);
    const sExtra = sol.vImpact * tau - 0.5 * sol.aAfterImpact * tau * tau;
    return {
      s1: sol.h + Math.max(0, sExtra),
      s2: sol.h,
      slack: true,
      v: vNow,
    };
  });

  $effect(() => {
    stats = [
      ['Accel a', sol.motion === 'rest' ? '0 m s⁻²' : `${fmt(sol.a, 2)} m s⁻²`],
      ['Tension T', `${fmt(sol.T, 2)} N`],
      ['Force on pulley', `${fmt(sol.pulleyForce, 2)} N`],
      ['Speed at impact', `${fmt(sol.vImpact, 2)} m s⁻¹`],
    ];
  });

  /* ---------- SVG Positions ---------- */
  const W = 680;
  const H = 325;
  const pxPerM = 46;

  const scene = $derived.by(() => {
    if (prefs.setup === 'atwood') {
      const px = 340;
      const py = 54;
      const yBase1 = 165 - anim.s1 * pxPerM;
      const yBase2 = 165 + anim.s2 * pxPerM;
      const floorY = 165 + sol.h * pxPerM + 20;
      return {
        px, py, floorY,
        m1x: px - 36, m1y: Math.max(88, Math.min(280, yBase1)),
        m2x: px + 36, m2y: Math.min(floorY - 20, Math.max(88, yBase2)),
        rot1: 0, apexX: px, apexY: py, baseX: px, baseY: py,
      };
    }
    if (prefs.setup === 'table') {
      const px = 448;
      const py = 122;
      const tableY = 140;
      const floorY = Math.min(298, tableY + 34 + sol.h * pxPerM);
      const startX = 165;
      const m1x = Math.min(px - 36, startX + anim.s1 * pxPerM);
      const m2y = Math.min(floorY - 20, py + 44 + anim.s2 * pxPerM);
      return {
        px, py, tableY, floorY,
        m1x, m1y: tableY - 18,
        m2x: px + 18, m2y,
        rot1: 0, apexX: px, apexY: py, baseX: 90, baseY: tableY,
      };
    }
    // Slope
    const th = sol.theta;
    const apexX = 432;
    const apexY = 92;
    const baseY = 266;
    const slopeRun = (baseY - apexY) / Math.tan(th);
    const baseX = Math.max(60, apexX - slopeRun);
    const ux = Math.cos(th);
    const uy = -Math.sin(th);
    const nx = -Math.sin(th);
    const ny = -Math.cos(th);
    const px = apexX + 12 * nx + 14;
    const py = apexY - 12;

    const midDist = 185;
    const dAlong = Math.min(midDist + 95, Math.max(45, midDist + anim.s1 * pxPerM));
    const m1x = baseX + dAlong * ux + 18 * nx;
    const m1y = baseY + dAlong * uy + 18 * ny;
    const floorY = Math.min(302, py + 46 + sol.h * pxPerM);
    const m2y = Math.min(floorY - 20, py + 42 + anim.s2 * pxPerM);

    return {
      px, py, floorY,
      m1x, m1y,
      m2x: px + 18, m2y,
      rot1: -prefs.angleDeg,
      apexX, apexY, baseX, baseY,
    };
  });
</script>

<main class="layout mc-two" hidden={off} data-app-workspace-manual={manualWorkspace ? '' : undefined}>
  <section class="panel stage" aria-label="Pulleys and connected particles">
    <div class="stage-head">
      <div class="label-chip">
        Pulleys &amp; Connected Particles
        <small>M1 · WME01</small>
      </div>
      <div class="stage-tools">
        <Seg label="Pulley setup" options={SETUP_OPTS} bind:value={prefs.setup} />
      </div>
    </div>

    <div class="mc-presets">
      <small>Motion</small>
      <button type="button" class="btn sm primary" disabled={sol.motion === 'rest'} onclick={() => { if (simT >= totalAnimT - 1e-6) simT = 0; playing = !playing; }}>
        {playing ? 'Pause' : simT > 0 && simT < totalAnimT - 1e-6 ? 'Resume' : 'Release'}
      </button>
      <button type="button" class="btn sm" onclick={() => { playing = false; simT = 0; }}>Reset</button>
      <span class="muted mc-motion-readout">
        {anim.slack ? 'String slack (m₂ hit floor)!' : `t = ${fmt(simT, 2)} s · v = ${fmt(anim.v, 2)} m s⁻¹`}
      </span>
    </div>

    <div class="mc-board">
      <svg class="mc-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Pulley system diagram">
        <defs>
          <marker id="mc-p-red" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--redox)" /></marker>
          <marker id="mc-p-acc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--accent)" /></marker>
          <marker id="mc-p-good" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--good)" /></marker>
        </defs>

        <!-- Structure (slope/table/ceiling) -->
        {#if prefs.setup === 'atwood'}
          <line class="axis" x1="250" y1="18" x2="430" y2="18" />
          <line x1="340" y1="18" x2="340" y2={scene.py} stroke="var(--ink)" stroke-width="2.4" />
        {:else if prefs.setup === 'table'}
          <rect class="surface" x="90" y={scene.tableY} width={scene.px - 90 - 8} height="34" rx="2" />
          <line x1={scene.px - 16} y1={scene.tableY} x2={scene.px} y2={scene.py} stroke="var(--ink)" stroke-width="2.4" />
        {:else}
          <polygon class="surface" points={`${scene.baseX},${scene.baseY} ${scene.apexX},${scene.apexY} ${scene.apexX},${scene.baseY}`} />
          <line x1={scene.apexX} y1={scene.apexY} x2={scene.px} y2={scene.py} stroke="var(--ink)" stroke-width="2.4" />
        {/if}

        <!-- Floor -->
        <line class="dashed" x1="120" y1={scene.floorY} x2="610" y2={scene.floorY} />
        <text class="tick-t" x="595" y={scene.floorY - 6} text-anchor="end">floor (h = {fmtTrim(sol.h, 2)} m)</text>

        <!-- Strings -->
        {#if prefs.setup === 'atwood'}
          <line class="string" class:slack={anim.slack} x1={scene.m1x} y1={scene.m1y - 18} x2={scene.px - 18} y2={scene.py} />
          <line class="string" class:slack={anim.slack} x1={scene.px + 18} y1={scene.py} x2={scene.m2x} y2={scene.m2y - 18} />
        {:else}
          <line class="string" class:slack={anim.slack} x1={scene.m1x} y1={scene.m1y} x2={scene.px} y2={scene.py} />
          <line class="string" class:slack={anim.slack} x1={scene.px + 18} y1={scene.py} x2={scene.m2x} y2={scene.m2y - 18} />
        {/if}

        <!-- Pulley wheel & resultant pulley force -->
        <circle cx={scene.px} cy={scene.py} r="18" fill="var(--surf)" stroke="var(--ink)" stroke-width="2.4" />
        <circle cx={scene.px} cy={scene.py} r="4" fill="var(--ink)" />
        {#if !anim.slack}
          {@const pAng = (sol.pulleyAngleDeg * Math.PI) / 180}
          <line x1={scene.px} y1={scene.py} x2={scene.px + 42 * Math.sin(pAng)} y2={scene.py + 42 * Math.cos(pAng)} stroke="var(--good)" stroke-width="2.4" marker-end="url(#mc-p-good)" />
        {/if}

        <!-- Mass 1 -->
        <g transform={`translate(${scene.m1x.toFixed(1)}, ${scene.m1y.toFixed(1)}) rotate(${scene.rot1})`}>
          <rect class="block" x="-24" y="-18" width="48" height="36" rx="4" />
          <text x="0" y="4" text-anchor="middle" font-family="var(--f-mono)" font-weight="700" font-size="11.5" fill="var(--ink)">{fmtTrim(sol.m1, 1)} kg</text>
        </g>

        <!-- Mass 2 -->
        <g transform={`translate(${scene.m2x.toFixed(1)}, ${scene.m2y.toFixed(1)})`}>
          <rect class="mass2" x="-22" y="-18" width="44" height="36" rx="4" />
          <text x="0" y="4" text-anchor="middle" font-family="var(--f-mono)" font-weight="700" font-size="11.5" fill="var(--ink)">{fmtTrim(sol.m2, 1)} kg</text>
          <line x1="0" y1="18" x2="0" y2="54" stroke="var(--redox)" stroke-width="2.2" marker-end="url(#mc-p-red)" />
          <text class="flab" x="8" y="46" fill="var(--redox)">{sol.m2}g</text>
          {#if !anim.slack}
            <line x1="0" y1="-18" x2="0" y2="-48" stroke="var(--accent)" stroke-width="2.2" marker-end="url(#mc-p-acc)" />
            <text class="flab" x="10" y="-36" fill="var(--accent)">T</text>
          {/if}
        </g>
      </svg>

      <div class="mc-key">
        <span><i class="k pull"></i> Tension T = {fmt(sol.T, 2)} N</span>
        <span><i class="k norm"></i> Force on pulley = {fmt(sol.pulleyForce, 2)} N</span>
        <span><i class="k weight"></i> Weights m₁g, m₂g</span>
      </div>
    </div>

    <div class="mc-card" style="margin-top:12px">
      <h3>Connected-Particle Equations (g = {G})</h3>
      <ul class="mc-work">
        <li><b>Eqn (1)</b><span>{sol.eq1}</span></li>
        <li><b>Eqn (2)</b><span>{sol.eq2}</span></li>
        <li><b>System</b><span>Solve (1) + (2): a = {fmt(sol.a, 3)} m s⁻²,  T = {fmt(sol.T, 2)} N</span></li>
        <li><b>Impact</b><span>Falls h = {fmtTrim(sol.h, 2)} m in {fmt(sol.tImpact, 2)} s → v = {fmt(sol.vImpact, 2)} m s⁻¹{sol.motion === 'm2_down' ? `; then T = 0 and m₁ travels ${Number.isFinite(sol.sExtraAfterSlack) ? fmt(sol.sExtraAfterSlack, 2) + ' m further' : 'without stopping'}` : ''}</span></li>
      </ul>
      <div class="mc-verdict ok" style="margin-top:8px">
        <span class="mc-pill ok">M1.1.1 Assumptions</span>
        <span><b>Light inextensible string</b> → T is constant throughout and both particles share the same |a| &amp; |v|. <b>Smooth pulley</b> → T is equal on both sides.</span>
      </div>
    </div>
  </section>

  {#if !manualWorkspace}{@render controls()}{/if}
</main>

{#if manualWorkspace}
  <SimControls scope={`mechanics:pulleys:${prefs.setup}`} labClass="mc-two">{@render controls()}</SimControls>
{/if}

{#snippet controls()}
  <aside class="panel side" aria-label="Pulley controls">
    <div class="ph"><h2>System Parameters</h2></div>
    <div class="ctls">
      <div class="row2">
        <label class="ctl"><span class="ctl-l">Mass m₁ (kg)</span><input class="inp" type="number" min="0.5" max="30" step="0.5" bind:value={prefs.m1} /></label>
        <label class="ctl"><span class="ctl-l">Mass m₂ (kg)</span><input class="inp" type="number" min="0.5" max="30" step="0.5" bind:value={prefs.m2} /></label>
      </div>
      {#if prefs.setup !== 'atwood'}
        <label class="ctl">
          <span class="ctl-l">Friction μ on surface <b>{fmtTrim(prefs.mu, 2)}</b></span>
          <input class="slider" type="range" min="0" max="0.9" step="0.02" bind:value={prefs.mu} />
        </label>
      {/if}
      {#if prefs.setup === 'slope'}
        <label class="ctl">
          <span class="ctl-l">Slope angle θ <b>{prefs.angleDeg}°</b></span>
          <input class="slider" type="range" min="15" max="60" step="1" bind:value={prefs.angleDeg} />
        </label>
      {/if}
      <label class="ctl">
        <span class="ctl-l">Drop height h <b>{fmtTrim(prefs.dropHeight, 2)} m</b></span>
        <input class="slider" type="range" min="0.5" max="3.0" step="0.1" bind:value={prefs.dropHeight} />
      </label>

      <p class="why">
        {prefs.setup === 'atwood'
          ? 'Because both string halves point vertically downward, the resultant force exerted on the pulley is 2T vertically downward.'
          : prefs.setup === 'table'
          ? 'Horizontal and vertical tension pull the pulley at 45° below the horizontal with resultant √2 · T.'
          : `Force on the slope pulley is 2T cos((90° − ${prefs.angleDeg}°)/2) = ${fmt(sol.pulleyForce, 2)} N bisecting the string angle.`}
      </p>
    </div>

    <TopicLinks items={[
      { id: 'M1.1.1', label: 'Assumptions' },
      { id: 'M1.4.1', label: 'Newton’s laws' },
      { id: 'M1.4.2', label: 'Connected particles' },
      { id: 'M1.4.4', label: 'Friction' },
    ]} />
  </aside>
{/snippet}
