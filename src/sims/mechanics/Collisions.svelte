<script lang="ts" module>
  export interface CollisionPrefs {
    mode: '1d' | '2d';
    mA: number;
    mB: number;
    uA: number;
    uB: number;
    e: number;
    hasWall: boolean;
    wallDist: number;
    eWall: number;
    mass2d: number;
    ux: number;
    uy: number;
    vx: number;
    vy: number;
  }

  export const COLLISION_PREFS: CollisionPrefs = {
    mode: '1d',
    mA: 3,
    mB: 2,
    uA: 5,
    uB: -2,
    e: 0.6,
    hasWall: true,
    wallDist: 6,
    eWall: 0.8,
    mass2d: 2,
    ux: 4,
    uy: -2,
    vx: -2,
    vy: 5,
  };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { SimControls } from '../../components/ui/drawer';
  import { watchNextPhone } from '../../lib/watchNextPhone';
  import Seg from '../../components/ui/Seg.svelte';
  import TopicLinks from './TopicLinks.svelte';
  import { fmt, fmtTrim, solveCollision1D, solveImpulse2D } from './physics';

  let { prefs, hidden: off = false, stats = $bindable([]) }: {
    prefs: CollisionPrefs;
    hidden?: boolean;
    stats?: [string, string | number][];
  } = $props();

  let nextPhone = $state(false);
  const manualWorkspace = $derived(nextPhone && !off);
  onMount(() => watchNextPhone((active) => { nextPhone = active; }));

  const c1 = $derived.by(() => solveCollision1D(prefs));
  const c2 = $derived.by(() => solveImpulse2D(prefs.mass2d, prefs.ux, prefs.uy, prefs.vx, prefs.vy));

  const PRESETS_1D = [
    { id: 'bounce', label: 'Head-on + wall bounce', apply: () => Object.assign(prefs, { mode: '1d', mA: 3, mB: 2, uA: 5, uB: -2, e: 0.6, hasWall: true, wallDist: 6, eWall: 0.8 }) },
    { id: 'elastic', label: 'Perfectly elastic (e = 1)', apply: () => Object.assign(prefs, { mode: '1d', mA: 2, mB: 2, uA: 6, uB: 0, e: 1, hasWall: false }) },
    { id: 'coal', label: 'Coalesce (e = 0)', apply: () => Object.assign(prefs, { mode: '1d', mA: 4, mB: 2, uA: 6, uB: 0, e: 0, hasWall: false }) },
    { id: 'dbl', label: 'Double impact off wall', apply: () => Object.assign(prefs, { mode: '1d', mA: 4, mB: 1, uA: 4, uB: 0, e: 0.8, hasWall: true, wallDist: 5, eWall: 1 }) },
  ];

  let playing = $state(false);
  let simT = $state(0);
  let rafId = 0;

  const sig = $derived(`${prefs.mode}:${prefs.mA}:${prefs.mB}:${prefs.uA}:${prefs.uB}:${prefs.e}:${prefs.hasWall}:${prefs.wallDist}:${prefs.eWall}`);
  let prevSig = '';
  $effect(() => {
    if (sig !== prevSig) {
      prevSig = sig;
      playing = false;
      simT = 0;
    }
  });

  // Piecewise 1D kinematic timeline: A starts at xA0 = -4, B at xB0 = 0, wall at wallDist
  const timeline = $derived.by(() => {
    const xA0 = -4;
    const xB0 = 0;
    const wallX: number = c1.hitsWall ? (c1.wallDist ?? prefs.wallDist) : 1e6;
    if (!c1.willCollide) {
      return { tEnd: 2.5, tCol1: 999, tWall: 999, tCol2: 999, xA0, xB0, wallX, xCol1: 0, xA_atW: 0 };
    }
    const tCol1 = (xB0 - xA0) / (c1.uA - c1.uB);
    const xCol1 = xB0 + c1.uB * tCol1;
    let tWall = 999;
    let xA_atW = xCol1;
    let tCol2 = 999;
    if (c1.hitsWall && c1.vB1 > 1e-6 && wallX > xCol1) {
      tWall = tCol1 + (wallX - xCol1) / c1.vB1;
      xA_atW = xCol1 + c1.vA1 * (tWall - tCol1);
      if (c1.secondCollision && c1.vA1 > c1.vBWall + 1e-6) {
        tCol2 = tWall + (wallX - xA_atW) / (c1.vA1 - c1.vBWall);
      }
    }
    const tEnd = Math.min(7, (Number.isFinite(tCol2) && tCol2 < 50 ? tCol2 + 1.2 : c1.hitsWall ? tWall + 1.4 : tCol1 + 1.8));
    return { tEnd, tCol1, tWall, tCol2, xCol1, wallX, xA_atW };
  });

  $effect(() => {
    if (off || !playing || prefs.mode !== '1d') return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      simT = Math.min(timeline.tEnd, simT + dt);
      if (simT >= timeline.tEnd - 1e-6) {
        playing = false;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  });

  const sx1d = (x: number) => 310 + x * 42;

  const pos1D = $derived.by(() => {
    const tl = timeline;
    let xA: number, xB: number, vA: number, vB: number, phase: string;
    if (!c1.willCollide || simT < tl.tCol1) {
      xA = -4 + c1.uA * simT;
      xB = c1.uB * simT;
      vA = c1.uA;
      vB = c1.uB;
      phase = 'Approaching';
    } else if (simT < tl.tWall) {
      const dt = simT - tl.tCol1;
      xA = tl.xCol1 + c1.vA1 * dt;
      xB = tl.xCol1 + c1.vB1 * dt;
      vA = c1.vA1;
      vB = c1.vB1;
      phase = 'After 1st impact';
    } else if (!c1.secondCollision || simT < tl.tCol2) {
      const dt = simT - tl.tWall;
      xA = tl.xA_atW + c1.vA1 * dt;
      xB = tl.wallX + c1.vBWall * dt;
      vA = c1.vA1;
      vB = c1.vBWall;
      phase = 'After wall rebound';
    } else {
      const dt = simT - tl.tCol2;
      const xCol2 = tl.wallX + c1.vBWall * (tl.tCol2 - tl.tWall);
      xA = xCol2 + c1.vA2 * dt;
      xB = xCol2 + c1.vB2 * dt;
      vA = c1.vA2;
      vB = c1.vB2;
      phase = 'After 2nd impact';
    }
    const ax = Math.max(46, Math.min(620, sx1d(xA)));
    const bx = Math.max(46, Math.min(prefs.hasWall ? sx1d(prefs.wallDist) : 630, sx1d(xB)));
    return { xA, xB, ax, bx, vA, vB, phase };
  });

  $effect(() => {
    if (prefs.mode === '1d') {
      stats = [
        ['v_A₁', `${fmt(c1.vA1, 2)} m s⁻¹`],
        ['v_B₁', `${fmt(c1.vB1, 2)} m s⁻¹`],
        ['KE lost', `${fmt(c1.keLoss1, 2)} J`],
        ['2nd hit?', c1.secondCollision ? 'Yes' : 'No'],
      ];
    } else {
      stats = [
        ['I_x, I_y', `(${fmt(c2.ix, 2)}, ${fmt(c2.iy, 2)})`],
        ['|I|', `${fmt(c2.iMag, 2)} N s`],
        ['Dir angle', `${fmt(c2.angleDeg, 1)}°`],
        ['Deflection', `${fmt(c2.deflectionDeg, 1)}°`],
      ];
    }
  });

  const max2d = $derived(Math.max(4, Math.abs(prefs.ux), Math.abs(prefs.uy), Math.abs(prefs.vx), Math.abs(prefs.vy)) * 1.35);
  const v2sx = (x: number) => 340 + (x / max2d) * 140;
  const v2sy = (y: number) => 165 - (y / max2d) * 125;
</script>

<main class="layout mc-two" hidden={off} data-app-workspace-manual={manualWorkspace ? '' : undefined}>
  <section class="panel stage" aria-label="Collisions and impulse">
    <div class="stage-head">
      <div class="label-chip">
        {prefs.mode === '1d' ? 'Direct Collisions & Restitution' : '2D Vector Impulse'}
        <small>M1 · M2</small>
      </div>
      <div class="stage-tools">
        <Seg label="Collision mode" options={[['1d', '1D Impact & Wall'], ['2d', '2D Impulse (i, j)']] as const} bind:value={prefs.mode} />
      </div>
    </div>

    {#if prefs.mode === '1d'}
      <div class="mc-presets">
        <small>Presets</small>
        {#each PRESETS_1D as pr (pr.id)}
          <button type="button" class="chip" onclick={pr.apply}>{pr.label}</button>
        {/each}
        <button type="button" class="btn sm primary" onclick={() => { if (simT >= timeline.tEnd - 1e-6) simT = 0; playing = !playing; }}>
          {playing ? 'Pause' : simT > 0 && simT < timeline.tEnd - 1e-6 ? 'Resume' : 'Collide'}
        </button>
        <button type="button" class="btn sm" onclick={() => { playing = false; simT = 0; }}>Reset</button>
      </div>
    {/if}

    <div class="mc-board">
      {#if prefs.mode === '1d'}
        <svg class="mc-svg" viewBox="0 0 680 230" role="img" aria-label="1D sphere collision track">
          <defs>
            <marker id="mc-c-vel" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--cond)" /></marker>
          </defs>

          <line class="axis" x1="28" y1="154" x2="652" y2="154" />
          {#if prefs.hasWall}
            {@const wx = Math.min(636, sx1d(prefs.wallDist) + 22)}
            <rect class="surface" x={wx} y="44" width="18" height="112" rx="2" />
            <text class="tick-t" x={wx - 6} y="56" text-anchor="end">Wall (e_w = {fmtTrim(prefs.eWall, 2)})</text>
          {/if}

          <!-- Sphere A -->
          <circle cx={pos1D.ax} cy="132" r="22" fill="color-mix(in srgb, var(--accent) 28%, var(--surf))" stroke="var(--accent)" stroke-width="2.4" />
          <text x={pos1D.ax} y="136" text-anchor="middle" font-family="var(--f-mono)" font-weight="700" font-size="12" fill="var(--ink)">A: {prefs.mA}kg</text>
          {#if Math.abs(pos1D.vA) > 0.05}
            <line x1={pos1D.ax} y1="96" x2={pos1D.ax + Math.sign(pos1D.vA) * Math.min(64, Math.max(18, Math.abs(pos1D.vA) * 9))} y2="96" stroke="var(--cond)" stroke-width="2.4" marker-end="url(#mc-c-vel)" />
            <text class="flab" x={pos1D.ax} y="84" text-anchor="middle" fill="var(--cond)">{fmt(pos1D.vA, 2)} m s⁻¹</text>
          {/if}

          <!-- Sphere B -->
          <circle cx={pos1D.bx} cy="132" r="22" fill="color-mix(in srgb, var(--cond) 26%, var(--surf))" stroke="var(--cond)" stroke-width="2.4" />
          <text x={pos1D.bx} y="136" text-anchor="middle" font-family="var(--f-mono)" font-weight="700" font-size="12" fill="var(--ink)">B: {prefs.mB}kg</text>
          {#if Math.abs(pos1D.vB) > 0.05}
            <line x1={pos1D.bx} y1="96" x2={pos1D.bx + Math.sign(pos1D.vB) * Math.min(64, Math.max(18, Math.abs(pos1D.vB) * 9))} y2="96" stroke="var(--amph)" stroke-width="2.4" marker-end="url(#mc-c-vel)" />
            <text class="flab" x={pos1D.bx} y="84" text-anchor="middle" fill="var(--amph)">{fmt(pos1D.vB, 2)} m s⁻¹</text>
          {/if}

          <text class="tick-t" x="32" y="26">Phase: {pos1D.phase} · t = {fmt(simT, 2)} s</text>
        </svg>
      {:else}
        <svg class="mc-svg" viewBox="0 0 680 310" role="img" aria-label="2D velocity and impulse vectors">
          <defs>
            <marker id="mc-v-u" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--cond)" /></marker>
            <marker id="mc-v-v" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--good)" /></marker>
            <marker id="mc-v-i" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--redox)" /></marker>
          </defs>
          <line class="axis" x1="80" y1="165" x2="600" y2="165" />
          <line class="axis" x1="340" y1="20" x2="340" y2="295" />
          <line x1="340" y1="165" x2={v2sx(prefs.ux)} y2={v2sy(prefs.uy)} stroke="var(--cond)" stroke-width="2.6" marker-end="url(#mc-v-u)" />
          <text class="flab" x={v2sx(prefs.ux)} y={v2sy(prefs.uy) - 10} fill="var(--cond)">u = ({prefs.ux}, {prefs.uy})</text>
          <line x1="340" y1="165" x2={v2sx(prefs.vx)} y2={v2sy(prefs.vy)} stroke="var(--good)" stroke-width="2.6" marker-end="url(#mc-v-v)" />
          <text class="flab" x={v2sx(prefs.vx)} y={v2sy(prefs.vy) - 10} fill="var(--good)">v = ({prefs.vx}, {prefs.vy})</text>
          <line x1={v2sx(prefs.ux)} y1={v2sy(prefs.uy)} x2={v2sx(prefs.vx)} y2={v2sy(prefs.vy)} stroke="var(--redox)" stroke-width="2.2" stroke-dasharray="5 3" marker-end="url(#mc-v-i)" />
          <text class="flab" x={(v2sx(prefs.ux) + v2sx(prefs.vx)) / 2 + 8} y={(v2sy(prefs.uy) + v2sy(prefs.vy)) / 2} fill="var(--redox)">I = m(v − u)</text>
        </svg>
      {/if}
    </div>

    <div class="mc-card" style="margin-top:12px">
      <h3>Edexcel Working</h3>
      {#if prefs.mode === '1d'}
        <ul class="mc-work">
          <li><b>CLM</b><span>{c1.mA}({c1.uA}) + {c1.mB}({c1.uB}) = {c1.mA}v_A + {c1.mB}v_B = {fmt(c1.mA * c1.uA + c1.mB * c1.uB, 2)}</span></li>
          <li><b>NLR (e={fmtTrim(c1.e, 2)})</b><span>v_B − v_A = e(u_A − u_B) = {fmt(c1.e * (c1.uA - c1.uB), 2)} → v_A = {fmt(c1.vA1, 3)}, v_B = {fmt(c1.vB1, 3)} m s⁻¹</span></li>
          <li><b>Impulse</b><span>I on B = m_B(v_B − u_B) = {fmt(c1.impulse1OnB, 2)} N s</span></li>
          <li><b>Energy</b><span>KE before = {fmt(c1.keBefore, 2)} J · after = {fmt(c1.keAfter1, 2)} J · loss ΔKE = {fmt(c1.keLoss1, 2)} J</span></li>
          {#if c1.hitsWall}
            <li><b>Wall</b><span>v_B rebounds as −e_w v_B = {fmt(c1.vBWall, 3)} m s⁻¹ (|I_wall| = {fmt(c1.wallImpulseMag, 2)} N s)</span></li>
          {/if}
          {#if c1.secondCollision}
            <li><b>2nd hit</b><span>Because v_A ({fmt(c1.vA1, 2)}) &gt; v_B' ({fmt(c1.vBWall, 2)}), they collide again → v_A₂ = {fmt(c1.vA2, 3)}, v_B₂ = {fmt(c1.vB2, 3)} m s⁻¹</span></li>
          {/if}
        </ul>
      {:else}
        <ul class="mc-work">
          <li><b>Vector I</b><span>I = m(v − u) = {c2.mass}(( {prefs.vx}i + {prefs.vy}j ) − ( {prefs.ux}i + {prefs.uy}j )) = ({fmt(c2.ix, 2)}i + {fmt(c2.iy, 2)}j) N s</span></li>
          <li><b>Magnitude</b><span>|I| = √({fmt(c2.ix, 2)}² + {fmt(c2.iy, 2)}²) = {fmt(c2.iMag, 3)} N s at {fmt(c2.angleDeg, 1)}° to +i</span></li>
          <li><b>Deflection</b><span>Angle turned = {fmt(c2.deflectionDeg, 1)}° · ΔKE = {fmt(c2.keDelta, 2)} J</span></li>
        </ul>
      {/if}
    </div>
  </section>

  {#if !manualWorkspace}{@render controls()}{/if}
</main>

{#if manualWorkspace}
  <SimControls scope={`mechanics:collisions:${prefs.mode}`} labClass="mc-two">{@render controls()}</SimControls>
{/if}

{#snippet controls()}
  <aside class="panel side" aria-label="Collision parameters">
    <div class="ph"><h2>Parameters</h2></div>
    <div class="ctls">
      {#if prefs.mode === '1d'}
        <div class="row2">
          <label class="ctl"><span class="ctl-l">Mass A (kg)</span><input class="inp" type="number" min="0.5" step="0.5" bind:value={prefs.mA} /></label>
          <label class="ctl"><span class="ctl-l">Mass B (kg)</span><input class="inp" type="number" min="0.5" step="0.5" bind:value={prefs.mB} /></label>
        </div>
        <div class="row2">
          <label class="ctl"><span class="ctl-l">u_A (→ +)</span><input class="inp" type="number" step="0.5" bind:value={prefs.uA} /></label>
          <label class="ctl"><span class="ctl-l">u_B (→ +)</span><input class="inp" type="number" step="0.5" bind:value={prefs.uB} /></label>
        </div>
        <label class="ctl">
          <span class="ctl-l">Coefficient of restitution e <b>{fmtTrim(prefs.e, 2)}</b></span>
          <input class="slider" type="range" min="0" max="1" step="0.05" bind:value={prefs.e} />
        </label>
        <label class="sb-quiz" style="margin-left:0">
          <input type="checkbox" bind:checked={prefs.hasWall} />
          Include vertical wall on the right
        </label>
        {#if prefs.hasWall}
          <div class="row2">
            <label class="ctl"><span class="ctl-l">Wall restitution e_w</span><input class="inp" type="number" min="0" max="1" step="0.05" bind:value={prefs.eWall} /></label>
            <label class="ctl"><span class="ctl-l">Wall distance (m)</span><input class="inp" type="number" min="2" max="10" step="0.5" bind:value={prefs.wallDist} /></label>
          </div>
        {/if}
      {:else}
        <label class="ctl"><span class="ctl-l">Mass m (kg)</span><input class="inp" type="number" min="0.2" step="0.5" bind:value={prefs.mass2d} /></label>
        <div class="row2">
          <label class="ctl"><span class="ctl-l">u_x</span><input class="inp" type="number" step="0.5" bind:value={prefs.ux} /></label>
          <label class="ctl"><span class="ctl-l">u_y</span><input class="inp" type="number" step="0.5" bind:value={prefs.uy} /></label>
          <label class="ctl"><span class="ctl-l">v_x</span><input class="inp" type="number" step="0.5" bind:value={prefs.vx} /></label>
          <label class="ctl"><span class="ctl-l">v_y</span><input class="inp" type="number" step="0.5" bind:value={prefs.vy} /></label>
        </div>
      {/if}
    </div>

    <TopicLinks items={[
      { id: 'M1.4.3', label: 'Impulse & CLM' },
      { id: 'M2.4.1', label: '2D vector impulse' },
      { id: 'M2.4.2', label: 'Direct restitution' },
      { id: 'M2.4.3', label: 'Successive impacts' },
    ]} />
  </aside>
{/snippet}
