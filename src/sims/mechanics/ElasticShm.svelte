<script lang="ts" module>
  export interface ElasticPrefs {
    kind: 'spring' | 'string';
    mass: number;
    naturalLength: number;
    modulus: number;
    startExt: number;
  }

  export const ELASTIC_PREFS: ElasticPrefs = {
    kind: 'string',
    mass: 2,
    naturalLength: 1.0,
    modulus: 39.2,
    startExt: 1.2,
  };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { SimControls } from '../../components/ui/drawer';
  import { watchNextPhone } from '../../lib/watchNextPhone';
  import Seg from '../../components/ui/Seg.svelte';
  import TopicLinks from './TopicLinks.svelte';
  import { fmt, fmtTrim, G, solveElasticShm, elasticStateAt } from './physics';

  let { prefs, hidden: off = false, stats = $bindable([]) }: {
    prefs: ElasticPrefs;
    hidden?: boolean;
    stats?: [string, string | number][];
  } = $props();

  let phoneNext = $state(false);
  const manual = $derived(phoneNext && !off);
  onMount(() => watchNextPhone((active) => { phoneNext = active; }));

  const sol = $derived.by(() => solveElasticShm(prefs));

  let playing = $state(true);
  let simT = $state(0);
  let rafId = 0;

  $effect(() => {
    if (off || !playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      simT = (simT + dt) % Math.max(0.2, sol.totalPeriod * 2);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  });

  const cur = $derived.by(() => elasticStateAt(sol, simT));

  $effect(() => {
    stats = [
      ['Eq ext e', `${fmt(sol.eqExt, 3)} m`],
      ['Period T', `${fmt(sol.totalPeriod, 3)} s`],
      ['v_max', `${fmt(sol.vMax, 2)} m s⁻¹`],
      ['Slack?', sol.goesSlack ? 'Yes (free fall)' : 'No (pure SHM)'],
    ];
  });

  const springPath = (xTop: number, yTop: number, yBot: number, slack: boolean) => {
    const h = yBot - yTop;
    if (slack) {
      return `M${xTop},${yTop} Q${xTop + 26},${(yTop + yBot) / 2} ${xTop},${yBot}`;
    }
    if (prefs.kind === 'string') {
      return `M${xTop},${yTop} L${xTop},${yBot}`;
    }
    const coils = 10;
    const pts = [`M${xTop},${yTop}`];
    for (let i = 1; i < coils; i++) {
      const yy = yTop + (i / coils) * h;
      const xx = xTop + (i % 2 === 0 ? -12 : 12);
      pts.push(`L${xx},${yy.toFixed(1)}`);
    }
    pts.push(`L${xTop},${yBot.toFixed(1)}`);
    return pts.join(' ');
  };

  // Displacement waveform over two cycles
  const wavePlot = $derived.by(() => {
    const wx0 = 250;
    const ww = 400;
    const tMax = Math.max(0.5, sol.totalPeriod * 1.5);
    const maxExt = Math.max(sol.eqExt + sol.amplitude + 0.3, sol.l * 0.5);
    const minExt = Math.min(-sol.hAboveO - 0.2, sol.eqExt - sol.amplitude - 0.2);
    const sy = (extVal: number) => 42 + ((extVal - minExt) / Math.max(0.4, maxExt - minExt)) * 225;
    const sx = (t: number) => wx0 + (t / tMax) * ww;

    const pts: string[] = [];
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * tMax;
      const st = elasticStateAt(sol, t);
      pts.push(`${i === 0 ? 'M' : 'L'}${sx(t).toFixed(1)},${sy(st.ext).toFixed(1)}`);
    }
    const tMod = simT % tMax;
    const blockY = 60 + Math.max(18, (sol.l + cur.ext) * 75);
    const eqY = 60 + (sol.l + sol.eqExt) * 75;
    const natY = 60 + sol.l * 75;

    return {
      wx0, ww, sy, sx,
      path: pts.join(' '),
      curX: sx(tMod),
      curY: sy(cur.ext),
      blockY: Math.min(285, blockY),
      eqY: Math.min(285, eqY),
      natY: Math.min(285, natY),
    };
  });

  const totE = $derived(Math.max(1e-6, cur.ke + cur.epe + cur.gpe));
</script>

<main class="layout mc-two" hidden={off} data-app-workspace-manual={manual ? '' : undefined}>
  <section class="panel stage" aria-label="Elastic strings, springs and SHM">
    <div class="stage-head">
      <div class="label-chip">
        Elastic {prefs.kind === 'spring' ? 'Spring' : 'String'} &amp; SHM
        <small>M3 · WME03</small>
      </div>
      <div class="stage-tools">
        <Seg label="Elastic type" options={[['string', 'Elastic String'], ['spring', 'Elastic Spring']] as const} bind:value={prefs.kind} />
      </div>
    </div>

    <div class="mc-presets">
      <small>Motion</small>
      <button type="button" class="btn sm primary" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
      <button type="button" class="btn sm" onclick={() => { simT = 0; }}>Restart</button>
      <span class="muted mc-motion-readout">
        {cur.isSlack ? 'SLACK PHASE (free fall, T = 0)' : `x = ${fmt(cur.ext, 3)} m · T = ${fmt(cur.tension, 2)} N`}
      </span>
    </div>

    <div class="mc-board">
      <svg class="mc-svg" viewBox="0 0 680 310" role="img" aria-label="Vertical elastic oscillation and displacement trace">
        <!-- Anchor -->
        <line class="axis" x1="55" y1="36" x2="175" y2="36" />
        <text class="tick-t" x="115" y="26" text-anchor="middle">Anchor O</text>

        <!-- Natural length & Equilibrium guides -->
        <line class="dashed" x1="40" y1={wavePlot.natY} x2="210" y2={wavePlot.natY} />
        <text class="tick-t" x="42" y={wavePlot.natY - 5}>l = {fmtTrim(sol.l, 2)}m</text>
        <line class="dashed" x1="40" y1={wavePlot.eqY} x2="210" y2={wavePlot.eqY} />
        <text class="tick-t" x="180" y={wavePlot.eqY - 5} fill="var(--good)">eqm</text>

        <!-- String/Spring -->
        <path class="string" class:slack={cur.isSlack} d={springPath(115, 36, wavePlot.blockY - 14, cur.isSlack)} />
        <rect class="block" x="95" y={wavePlot.blockY - 14} width="40" height="28" rx="5" />
        <text x="115" y={wavePlot.blockY + 4} text-anchor="middle" font-family="var(--f-mono)" font-weight="700" font-size="11.5" fill="var(--ink)">{fmtTrim(sol.m, 1)}kg</text>

        <!-- Right waveform plot -->
        <line class="axis" x1={wavePlot.wx0} y1={wavePlot.sy(0)} x2={wavePlot.wx0 + wavePlot.ww} y2={wavePlot.sy(0)} />
        <line class="dashed" x1={wavePlot.wx0} y1={wavePlot.sy(sol.eqExt)} x2={wavePlot.wx0 + wavePlot.ww} y2={wavePlot.sy(sol.eqExt)} />
        <path d={wavePlot.path} fill="none" stroke="var(--cond)" stroke-width="2.4" />
        <circle cx={wavePlot.curX} cy={wavePlot.curY} r="5.5" fill="var(--accent)" />
        <text class="tick-t" x={wavePlot.wx0} y="24">Extension x(t) below natural length (+ down)</text>
      </svg>

      <div class="mc-ebars" aria-label="KE + EPE + GPE conservation">
        <i class="ke" style={`width:${(cur.ke / totE) * 100}%`} title={`KE ${fmt(cur.ke, 2)} J`}></i>
        <i class="epe" style={`width:${(cur.epe / totE) * 100}%`} title={`EPE ${fmt(cur.epe, 2)} J`}></i>
        <i class="gpe" style={`width:${(cur.gpe / totE) * 100}%`} title={`GPE ${fmt(cur.gpe, 2)} J`}></i>
      </div>
      <div class="mc-key">
        <span><i class="k vel"></i> KE = {fmt(cur.ke, 2)} J</span>
        <span><i class="k pull"></i> EPE = {fmt(cur.epe, 2)} J</span>
        <span><i class="k norm"></i> GPE = {fmt(cur.gpe, 2)} J (Total = {fmt(totE, 2)} J)</span>
      </div>
    </div>

    <div class="mc-card" style="margin-top:12px">
      <h3>Hooke’s Law &amp; SHM Equations (g = {G})</h3>
      <ul class="mc-work">
        <li><b>Equilibrium</b><span>T = λe/l = mg → e = mgl/λ = {fmt(sol.eqExt, 4)} m (stiffness k = {fmt(sol.k, 2)} N m⁻¹)</span></li>
        <li><b>SHM</b><span>ẍ = −(λ/ml)y → ω = √(λ/ml) = {fmt(sol.omega, 3)} rad s⁻¹ · T_shm = 2π/ω = {fmt(sol.periodShm, 3)} s</span></li>
        <li><b>Amplitudes</b><span>A = |x₀ − e| = {fmt(sol.amplitude, 3)} m · v_max = Aω = {fmt(sol.vMax, 2)} m s⁻¹</span></li>
        {#if sol.goesSlack}
          <li><b>Slack flight</b><span>Because A &gt; e, string goes slack with upward speed {fmt(sol.vSlack, 2)} m s⁻¹, rising {fmt(sol.hAboveO, 3)} m above O for {fmt(sol.tFlight, 3)} s!</span></li>
        {/if}
      </ul>
    </div>
  </section>

  {#if !manual}{@render controls()}{/if}
</main>

{#if manual}
  <SimControls scope="mechanics:elastic" labClass="mc-two">{@render controls()}</SimControls>
{/if}

{#snippet controls()}
  <aside class="panel side" aria-label="Elastic SHM controls">
    <div class="ph"><h2>Elastic Parameters</h2></div>
    <div class="ctls">
      <div class="row2">
        <label class="ctl"><span class="ctl-l">Mass m (kg)</span><input class="inp" type="number" min="0.5" step="0.5" bind:value={prefs.mass} /></label>
        <label class="ctl"><span class="ctl-l">Natural length l (m)</span><input class="inp" type="number" min="0.4" step="0.1" bind:value={prefs.naturalLength} /></label>
      </div>
      <label class="ctl">
        <span class="ctl-l">Modulus λ <b>{fmtTrim(prefs.modulus, 1)} N</b></span>
        <input class="slider" type="range" min="10" max="120" step="1" bind:value={prefs.modulus} />
      </label>
      <label class="ctl">
        <span class="ctl-l">Release extension x₀ <b>{fmtTrim(prefs.startExt, 2)} m</b></span>
        <input class="slider" type="range" min="0" max={Math.max(2, +(sol.l * 2.5).toFixed(1))} step="0.05" bind:value={prefs.startExt} />
      </label>
      <p class="why">
        Watch the difference: an elastic spring compresses symmetrically (pure SHM for any amplitude), whereas an elastic string goes slack once x ≤ 0 and enters projectile free-fall under gravity when released beyond 2e!
      </p>
    </div>

    <TopicLinks items={[
      { id: 'M3.1.1', label: 'Further kinematics' },
      { id: 'M3.2.1', label: 'Hooke’s law' },
      { id: 'M3.2.2', label: 'Elastic EPE' },
      { id: 'M3.3.2', label: 'SHM' },
      { id: 'M3.3.3', label: 'Elastic SHM' },
    ]} />
  </aside>
{/snippet}
