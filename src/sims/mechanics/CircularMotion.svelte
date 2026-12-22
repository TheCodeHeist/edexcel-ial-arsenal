<script lang="ts" module>
  export interface CirclePrefs {
    mode: 'vertical' | 'conical' | 'banked';
    mass: number;
    radius: number;
    uBottom: number;
    support: 'string' | 'rod';
    thetaDeg: number;
    cLength: number;
    cOmega: number;
    bRadius: number;
    bAngle: number;
    bSpeed: number;
    bMu: number;
  }

  export const CIRCLE_PREFS: CirclePrefs = {
    mode: 'vertical',
    mass: 1.5,
    radius: 1.2,
    uBottom: 7.0,
    support: 'string',
    thetaDeg: 60,
    cLength: 1.5,
    cOmega: 4.0,
    bRadius: 80,
    bAngle: 18,
    bSpeed: 22,
    bMu: 0.35,
  };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { SimControls } from '../../components/ui/drawer';
  import { watchNextPhone } from '../../lib/watchNextPhone';
  import Seg from '../../components/ui/Seg.svelte';
  import TopicLinks from './TopicLinks.svelte';
  import { deg2rad, fmt, fmtTrim, G, solveConicalPendulum, solveBankedTrack, solveVerticalCircle } from './physics';

  let { prefs, hidden: off = false, stats = $bindable([]) }: {
    prefs: CirclePrefs;
    hidden?: boolean;
    stats?: [string, string | number][];
  } = $props();

  let nextPhone = $state(false);
  const manualWorkspace = $derived(nextPhone && !off);
  onMount(() => watchNextPhone((active) => { nextPhone = active; }));

  const vert = $derived.by(() => solveVerticalCircle(prefs.mass, prefs.radius, prefs.uBottom, prefs.support, prefs.thetaDeg));
  const con = $derived.by(() => solveConicalPendulum(prefs.mass, prefs.cLength, prefs.cOmega));
  const bank = $derived.by(() => solveBankedTrack(1200, prefs.bRadius, prefs.bAngle, prefs.bSpeed, prefs.bMu));

  let playing = $state(false);
  let phase = $state(0);
  let rafId = 0;

  $effect(() => {
    if (off || !playing || prefs.mode === 'banked') return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (prefs.mode === 'vertical') {
        if (vert.outcome === 'complete') {
          const angularStep = (vert.speed / Math.max(0.3, vert.rad)) * (180 / Math.PI) * dt * 0.65;
          prefs.thetaDeg = (prefs.thetaDeg + angularStep) % 360;
        } else {
          phase += dt * Math.sqrt(G / Math.max(0.3, vert.rad));
          prefs.thetaDeg = +(vert.maxThetaDeg * Math.sin(phase)).toFixed(1);
        }
      } else {
        phase += dt * con.omega * 0.65;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  });

  // Parabolic projectile trail if string goes slack (2gr < u^2 < 5gr)
  const slackArcPath = $derived.by(() => {
    if (prefs.mode !== 'vertical' || vert.outcome !== 'slack' || vert.slackThetaDeg === null) return '';
    const Rpx = 105;
    const cx = 340;
    const cy = 158;
    const thS = deg2rad(vert.slackThetaDeg);
    const sx0 = vert.rad * Math.sin(thS);
    const sy0 = -vert.rad * Math.cos(thS);
    const vx0 = vert.slackSpeed * Math.cos(thS);
    const vy0 = vert.slackSpeed * Math.sin(thS);
    const pts: string[] = [];
    for (let i = 0; i <= 28; i++) {
      const t = (i / 28) * 0.7;
      const mx = sx0 + vx0 * t;
      const my = sy0 + vy0 * t - 0.5 * G * t * t;
      const px = cx + (mx / vert.rad) * Rpx;
      const py = cy - (my / vert.rad) * Rpx;
      if (py > 305) break;
      pts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`);
    }
    return pts.join(' ');
  });

  $effect(() => {
    if (prefs.mode === 'vertical') {
      stats = [
        ['v(θ)', `${fmt(vert.speed, 2)} m s⁻¹`],
        ['T / Thrust', `${fmt(vert.tensionSigned, 2)} N`],
        ['√(5gr) / √(4gr)', `${fmt(Math.sqrt(5 * G * vert.rad), 2)} / ${fmt(Math.sqrt(4 * G * vert.rad), 2)}`],
        ['Outcome', vert.outcome === 'complete' ? 'Full circle' : vert.outcome === 'slack' ? 'Goes slack' : 'Oscillates'],
      ];
    } else if (prefs.mode === 'conical') {
      stats = [
        ['Angle θ', `${fmt(con.thetaDeg, 2)}°`],
        ['Tension T', `${fmt(con.tension, 2)} N`],
        ['Radius r', `${fmt(con.radius, 3)} m`],
        ['Speed v', `${fmt(con.speed, 2)} m s⁻¹`],
      ];
    } else {
      stats = [
        ['Optimum v₀', `${fmt(bank.vOpt, 2)} m s⁻¹`],
        ['Safe [v_min, v_max]', `${fmt(bank.vMin, 1)} – ${Number.isFinite(bank.vMax) ? fmt(bank.vMax, 1) : '∞'}`],
        ['Reaction R', `${fmt(bank.R, 0)} N`],
        ['Friction F', `${fmt(Math.abs(bank.F_down), 0)} N`],
      ];
    }
  });

  /* ---------- Precomputed SVG Geometry ---------- */
  const vGeo = $derived.by(() => {
    const cx = 340, cy = 158, Rpx = 105;
    const th = deg2rad(vert.thetaUsedDeg);
    const bx = cx + Rpx * Math.sin(th);
    const by = cy + Rpx * Math.cos(th);
    return { cx, cy, Rpx, bx, by };
  });

  const cGeo = $derived.by(() => {
    const ox = 340, oy = 38, Lpx = 195;
    const th = deg2rad(con.thetaDeg);
    const dropY = oy + Lpx * Math.cos(th);
    const radPx = Lpx * Math.sin(th);
    const bx = ox + radPx * Math.cos(phase);
    const by = dropY + radPx * 0.25 * Math.sin(phase);
    return { ox, oy, dropY, radPx, bx, by };
  });

  const bGeo = $derived.by(() => {
    const th = deg2rad(bank.deg);
    return { th, cx: 340, cy: 195 };
  });
</script>

<main class="layout mc-two" hidden={off} data-app-workspace-manual={manualWorkspace ? '' : undefined}>
  <section class="panel stage" aria-label="Circular motion visualiser">
    <div class="stage-head">
      <div class="label-chip">
        {prefs.mode === 'vertical' ? 'Motion in a Vertical Circle' : prefs.mode === 'conical' ? 'Conical Pendulum (Horizontal Circle)' : 'Banked Track Turning'}
        <small>M3 · WME03</small>
      </div>
      <div class="stage-tools">
        <Seg label="Circular motion type" options={[['vertical', 'Vertical Circle'], ['conical', 'Conical'], ['banked', 'Banked']] as const} bind:value={prefs.mode} />
      </div>
    </div>

    {#if prefs.mode !== 'banked'}
      <div class="mc-presets">
        <small>Animate</small>
        <button type="button" class="btn sm primary" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
        {#if prefs.mode === 'vertical'}
          <button type="button" class="chip" onclick={() => { playing = false; prefs.thetaDeg = 0; }}>θ = 0° (bottom)</button>
          <button type="button" class="chip" onclick={() => { playing = false; prefs.thetaDeg = 90; }}>θ = 90°</button>
          <button type="button" class="chip" onclick={() => { playing = false; prefs.thetaDeg = 180; }}>θ = 180° (top)</button>
        {/if}
      </div>
    {/if}

    <div class="mc-board">
      {#if prefs.mode === 'vertical'}
        <svg class="mc-svg" viewBox="0 0 680 315" role="img" aria-label="Particle moving in a vertical circle">
          <defs>
            <marker id="mc-cr-t" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--accent)" /></marker>
            <marker id="mc-cr-w" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--redox)" /></marker>
          </defs>

          <circle class="orbit" cx={vGeo.cx} cy={vGeo.cy} r={vGeo.Rpx} />
          <line class="dashed" x1={vGeo.cx} y1={vGeo.cy} x2={vGeo.cx} y2={vGeo.cy + vGeo.Rpx} />
          <circle cx={vGeo.cx} cy={vGeo.cy} r="4" fill="var(--ink)" />

          {#if slackArcPath}
            <path class="trail" d={slackArcPath} />
          {/if}

          <!-- String / rod -->
          <line x1={vGeo.cx} y1={vGeo.cy} x2={vGeo.bx} y2={vGeo.by} stroke="var(--ink)" stroke-width={prefs.support === 'rod' ? 4 : 2} />

          <!-- Tension / Thrust vector along radius -->
          {#if Math.abs(vert.tensionSigned) > 0.1}
            {@const dirSign = vert.tensionSigned >= 0 ? -1 : 1}
            {@const vx = (vGeo.bx - vGeo.cx) / vGeo.Rpx}
            {@const vy = (vGeo.by - vGeo.cy) / vGeo.Rpx}
            <line x1={vGeo.bx} y1={vGeo.by} x2={vGeo.bx + dirSign * vx * 44} y2={vGeo.by + dirSign * vy * 44} stroke="var(--accent)" stroke-width="2.5" marker-end="url(#mc-cr-t)" />
            <text class="flab" x={vGeo.bx + dirSign * vx * 52} y={vGeo.by + dirSign * vy * 52} fill="var(--accent)">T = {fmt(vert.tensionSigned, 1)} N</text>
          {/if}

          <!-- Weight vector -->
          <line x1={vGeo.bx} y1={vGeo.by} x2={vGeo.bx} y2={vGeo.by + 42} stroke="var(--redox)" stroke-width="2.4" marker-end="url(#mc-cr-w)" />
          <circle cx={vGeo.bx} cy={vGeo.by} r="9" fill="var(--cond)" stroke="var(--surf)" stroke-width="2" />
          <text class="tick-t" x="20" y="26">θ = {fmt(vert.thetaUsedDeg, 1)}° · v = {fmt(vert.speed, 2)} m s⁻¹ · T = {fmt(vert.tensionSigned, 2)} N</text>
        </svg>
      {:else if prefs.mode === 'conical'}
        <svg class="mc-svg" viewBox="0 0 680 315" role="img" aria-label="Conical pendulum">
          <line class="axis" x1="220" y1={cGeo.oy} x2="460" y2={cGeo.oy} />
          <line class="dashed" x1={cGeo.ox} y1={cGeo.oy} x2={cGeo.ox} y2="275" />
          {#if con.isConical}
            <ellipse class="orbit" cx={cGeo.ox} cy={cGeo.dropY} rx={cGeo.radPx} ry={cGeo.radPx * 0.25} />
            <line class="dashed" x1={cGeo.ox} y1={cGeo.dropY} x2={cGeo.bx} y2={cGeo.by} />
          {/if}
          <line x1={cGeo.ox} y1={cGeo.oy} x2={cGeo.bx} y2={cGeo.by} stroke="var(--ink)" stroke-width="2.4" />
          <circle cx={cGeo.bx} cy={cGeo.by} r="10" fill="var(--accent)" stroke="var(--surf)" stroke-width="2" />
          <text class="tick-t" x="20" y="26">θ = {fmt(con.thetaDeg, 2)}° · r = {fmt(con.radius, 2)} m · ω_min = {fmt(con.wMin, 2)} rad s⁻¹</text>
        </svg>
      {:else}
        <svg class="mc-svg" viewBox="0 0 680 300" role="img" aria-label="Banked circular track">
          <defs>
            <marker id="mc-bk-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--good)" /></marker>
            <marker id="mc-bk-w" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--redox)" /></marker>
            <marker id="mc-bk-f" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--amph)" /></marker>
          </defs>
          <polygon class="surface" points={`130,245 550,245 550,${245 - 420 * Math.tan(bGeo.th)}`} />
          <g transform={`translate(${bGeo.cx}, ${bGeo.cy - 4}) rotate(${-bank.deg})`}>
            <rect class="block" x="-26" y="-22" width="52" height="22" rx="4" />
          </g>
          <line x1={bGeo.cx} y1={bGeo.cy - 14} x2={bGeo.cx - 64 * Math.sin(bGeo.th)} y2={bGeo.cy - 14 - 64 * Math.cos(bGeo.th)} stroke="var(--good)" stroke-width="2.6" marker-end="url(#mc-bk-r)" />
          <text class="flab" x={bGeo.cx - 72 * Math.sin(bGeo.th)} y={bGeo.cy - 22 - 72 * Math.cos(bGeo.th)} fill="var(--good)">R</text>
          <line x1={bGeo.cx} y1={bGeo.cy - 14} x2={bGeo.cx} y2={bGeo.cy + 46} stroke="var(--redox)" stroke-width="2.5" marker-end="url(#mc-bk-w)" />
          <text class="flab" x={bGeo.cx + 8} y={bGeo.cy + 42} fill="var(--redox)">mg</text>
          {#if Math.abs(bank.F_down) > 5}
            {@const dir = bank.F_down > 0 ? -1 : 1}
            <line x1={bGeo.cx} y1={bGeo.cy - 10} x2={bGeo.cx + dir * 52 * Math.cos(bGeo.th)} y2={bGeo.cy - 10 - dir * 52 * Math.sin(bGeo.th)} stroke="var(--amph)" stroke-width="2.5" marker-end="url(#mc-bk-f)" />
            <text class="flab" x={bGeo.cx + dir * 60 * Math.cos(bGeo.th)} y={bGeo.cy - 12 - dir * 60 * Math.sin(bGeo.th)} fill="var(--amph)">F</text>
          {/if}
        </svg>
      {/if}
    </div>

    <div class="mc-card" style="margin-top:12px">
      <h3>Edexcel M3 Working (g = {G})</h3>
      {#if prefs.mode === 'vertical'}
        <ul class="mc-work">
          <li><b>Energy</b><span>½mv² = ½mu² − mgr(1 − cos θ) → v(θ) = {fmt(vert.speed, 3)} m s⁻¹</span></li>
          <li><b>Radial</b><span>T − mg cos θ = mv²/r → T(θ) = m(u²/r + 3g cos θ − 2g) = {fmt(vert.tensionSigned, 2)} N</span></li>
          <li><b>Critical</b><span>Full circles need u ≥ √({vert.support === 'string' ? '5' : '4'}gr) = {fmt(vert.uFull, 2)} m s⁻¹; reaches 90° if u ≥ √(2gr) = {fmt(vert.uHalf, 2)} m s⁻¹</span></li>
        </ul>
        <div class="mc-verdict {vert.outcome === 'complete' ? 'ok' : vert.outcome === 'slack' ? 'warn' : 'ok'}">
          <span class="mc-pill {vert.outcome === 'complete' ? 'ok' : vert.outcome === 'slack' ? 'warn' : 'ok'}">
            {vert.outcome === 'complete' ? 'Complete circles' : vert.outcome === 'slack' ? `Slack at ${fmt(vert.slackThetaDeg ?? 0, 1)}°` : `Oscillates ±${fmt(vert.maxThetaDeg, 1)}°`}
          </span>
          <span>
            {#if vert.outcome === 'slack'}
              String loses tension (T = 0) at θ = {fmt(vert.slackThetaDeg ?? 0, 1)}° with v = {fmt(vert.slackSpeed, 2)} m s⁻¹ and enters free-fall projectile motion.
            {:else if vert.outcome === 'complete'}
              Completes full vertical circles (minimum {vert.support === 'string' ? 'tension' : 'rod reaction'} at top ≥ 0).
            {:else}
              Stops cleanly at θ = ±{fmt(vert.maxThetaDeg, 1)}° and swings back.
            {/if}
          </span>
        </div>
      {:else if prefs.mode === 'conical'}
        <ul class="mc-work">
          <li><b>Vertical</b><span>T cos θ = mg</span></li>
          <li><b>Radial</b><span>T sin θ = mrω² = m(l sin θ)ω² → T = mlω² = {fmt(con.tension, 2)} N</span></li>
          <li><b>Threshold</b><span>Needs ω &gt; √(g/l) = {fmt(con.wMin, 3)} rad s⁻¹ for θ &gt; 0</span></li>
        </ul>
      {:else}
        <ul class="mc-work">
          <li><b>No friction</b><span>v₀ = √(gr tan {bank.deg}°) = {fmt(bank.vOpt, 2)} m s⁻¹</span></li>
          <li><b>Safe range</b><span>{fmt(bank.vMin, 2)} m s⁻¹ ≤ v ≤ {Number.isFinite(bank.vMax) ? fmt(bank.vMax, 2) + ' m s⁻¹' : '∞'} (μ = {fmtTrim(bank.mu, 2)})</span></li>
        </ul>
        <div class="mc-verdict {bank.status.startsWith('slip') ? 'bad' : 'ok'}">
          <span class="mc-pill {bank.status.startsWith('slip') ? 'bad' : 'ok'}">
            {bank.status === 'slip_out' ? 'Skids outward!' : bank.status === 'slip_in' ? 'Slips inward!' : bank.status === 'opt' ? 'Zero friction needed' : 'Holds on curve'}
          </span>
          <span>F = {fmt(Math.abs(bank.F_down), 0)} N {bank.F_down >= 0 ? 'down the slope' : 'up the slope'} (F_max = {fmt(bank.fMax, 0)} N).</span>
        </div>
      {/if}
    </div>
  </section>

  {#if !manualWorkspace}{@render controls()}{/if}
</main>

{#if manualWorkspace}
  <SimControls scope={`mechanics:circle:${prefs.mode}`} labClass="mc-two">{@render controls()}</SimControls>
{/if}

{#snippet controls()}
  <aside class="panel side" aria-label="Circular motion controls">
    <div class="ph"><h2>Controls</h2></div>
    <div class="ctls">
      {#if prefs.mode === 'vertical'}
        <div class="ctl">
          <span class="ctl-l">Support type</span>
          <Seg label="Support" options={[['string', 'Light String (T ≥ 0)'], ['rod', 'Light Rod']] as const} bind:value={prefs.support} />
        </div>
        <label class="ctl">
          <span class="ctl-l">Bottom speed u <b>{fmtTrim(prefs.uBottom, 1)} m s⁻¹</b></span>
          <input class="slider" type="range" min="1" max="14" step="0.2" bind:value={prefs.uBottom} />
        </label>
        <label class="ctl">
          <span class="ctl-l">Inspect angle θ <b>{fmt(vert.thetaUsedDeg, 1)}°</b></span>
          <input class="slider" type="range" min="0" max="360" step="1" bind:value={prefs.thetaDeg} />
        </label>
        <div class="row2">
          <label class="ctl"><span class="ctl-l">Radius r (m)</span><input class="inp" type="number" min="0.3" max="5" step="0.1" bind:value={prefs.radius} /></label>
          <label class="ctl"><span class="ctl-l">Mass m (kg)</span><input class="inp" type="number" min="0.2" step="0.1" bind:value={prefs.mass} /></label>
        </div>
      {:else if prefs.mode === 'conical'}
        <label class="ctl">
          <span class="ctl-l">Angular speed ω <b>{fmtTrim(prefs.cOmega, 2)} rad s⁻¹</b></span>
          <input class="slider" type="range" min="1" max="10" step="0.1" bind:value={prefs.cOmega} />
        </label>
        <div class="row2">
          <label class="ctl"><span class="ctl-l">String l (m)</span><input class="inp" type="number" min="0.3" max="5" step="0.1" bind:value={prefs.cLength} /></label>
          <label class="ctl"><span class="ctl-l">Mass m (kg)</span><input class="inp" type="number" min="0.2" step="0.1" bind:value={prefs.mass} /></label>
        </div>
      {:else}
        <label class="ctl">
          <span class="ctl-l">Speed v <b>{prefs.bSpeed} m s⁻¹</b></span>
          <input class="slider" type="range" min="2" max="45" step="0.5" bind:value={prefs.bSpeed} />
        </label>
        <label class="ctl">
          <span class="ctl-l">Bank angle θ <b>{prefs.bAngle}°</b></span>
          <input class="slider" type="range" min="3" max="40" step="1" bind:value={prefs.bAngle} />
        </label>
        <div class="row2">
          <label class="ctl"><span class="ctl-l">Radius r (m)</span><input class="inp" type="number" min="10" max="250" step="5" bind:value={prefs.bRadius} /></label>
          <label class="ctl"><span class="ctl-l">Friction μ</span><input class="inp" type="number" min="0" max="1" step="0.05" bind:value={prefs.bMu} /></label>
        </div>
      {/if}
    </div>

    <TopicLinks items={[
      { id: 'M3.4.1', label: 'Angular speed' },
      { id: 'M3.4.2', label: 'Radial accel' },
      { id: 'M3.4.3', label: 'Horizontal circle' },
      { id: 'M3.4.4', label: 'Vertical circle' },
    ]} />
  </aside>
{/snippet}
