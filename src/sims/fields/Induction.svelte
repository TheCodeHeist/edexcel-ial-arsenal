<script lang="ts" module>
  export interface IndPrefs {
    mode: IndMode;
    B: number;
    N: number;
    freq: number;
    polarity: 1 | -1;
  }
  export const IND_PREFS: IndPrefs = { mode: 'magnet', B: 0.4, N: 200, freq: 1.0, polarity: 1 };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { Card } from '../../components/ui/card';
  import { SimControls } from '../../components/ui/drawer';
  import { watchNextPhone } from '../../lib/watchNextPhone';
  /* Electromagnetic Induction:
     - 'magnet': Hands-on grab-and-plunge magnet & coil + live centre-zero galvanometer + scrolling NΦ/ε trace
     - 'eddy': Plastic vs Aluminium vs Copper eddy-current braking tubes
     - 'generator': 3D rotating AC generator with manual angle crank & 90° phase shift oscilloscope (WPH14). */
  import View3D from './View3D.svelte';
  import LenzWorkbench, { type LiveSample } from './LenzWorkbench.svelte';
  import Seg from '../../components/ui/Seg.svelte';
  import type { IndLook } from './induction3d';
  import { genState, magnetState, IND_FACTS, type IndMode } from './induction';
  import { signed } from './consts';
  import { frameReady, isReducedMotion } from '../../lib/perf';

  let { prefs, hidden: off = false, stats = $bindable([]) }: {
    prefs: IndPrefs; hidden?: boolean; stats?: [string, string | number][];
  } = $props();

  let phoneNext = $state(false);
  const manual = $derived(phoneNext && !off && (prefs.mode !== 'eddy'));
  onMount(() => watchNextPhone((active) => { phoneNext = active; }));

  let seen = $state(false);
  $effect(() => { if (!off) seen = true; });
  let playing = $state(!isReducedMotion());
  let phase = $state(0);

  // Live workbench reference + streaming oscilloscope buffer for 'magnet' mode
  let workbench = $state<LenzWorkbench>();
  const BUF_LEN = 120;
  let liveSample = $state<LiveSample>({ flux: 0, emf: 0, x: -1.65, v: 0 });
  let fluxHist = $state<number[]>(Array(BUF_LEN).fill(0));
  let emfHist = $state<number[]>(Array(BUF_LEN).fill(0));
  let sampleTick = 0;

  function onWorkbenchSample(s: LiveSample) {
    liveSample = s;
    sampleTick++;
    if (sampleTick % 2 === 0) {
      fluxHist = [...fluxHist.slice(1), s.flux];
      emfHist = [...emfHist.slice(1), s.emf];
    }
  }

  $effect(() => {
    if (off || !playing || prefs.mode !== 'generator') return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const g = frameReady(now, last);
      if (g === 'go') {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        phase += 2 * Math.PI * prefs.freq * dt;
      } else if (g === 'hidden') {
        last = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  const AREA = 0.015; // m²
  const gen = $derived(genState(prefs.B, AREA, prefs.N, prefs.freq, phase));
  const mag = $derived(magnetState(prefs.N, prefs.freq * 0.7, phase));

  const fluxNow = $derived(prefs.mode === 'generator' ? gen.fluxLink : liveSample.flux);
  const emfNow = $derived(prefs.mode === 'generator' ? gen.emf : liveSample.emf);
  const emfNorm = $derived(prefs.mode === 'generator' ? gen.emf / Math.max(0.1, gen.peakEmf) : Math.max(-1, Math.min(1, liveSample.emf / 2.5)));
  const phaseDeg = $derived((((phase * 180) / Math.PI) % 360 + 360) % 360);

  const look = $derived<IndLook>({ mode: 'generator', phase, emfSign: emfNorm, turns: prefs.N });

  $effect(() => {
    stats = prefs.mode === 'generator'
      ? [
          ['NΦ', `${fluxNow.toFixed(2)} Wb`],
          ['Induced ε', `${signed(emfNow, 2)} V`],
          ['Peak ε₀', `${gen.peakEmf.toFixed(1)} V`],
        ]
      : prefs.mode === 'magnet'
        ? [
            ['NΦ', `${fluxNow.toFixed(2)} Wb`],
            ['Induced ε', `${signed(emfNow, 2)} V`],
            ['Speed |v|', `${Math.abs(liveSample.v).toFixed(1)} u/s`],
          ]
        : [
            ['Tubes', 'Plastic · Al · Cu'],
            ['Law', 'F_eddy ∝ σ v'],
          ];
  });

  // Dual trace SVG
  const X0 = 48, X1 = 532, YMID = 112, AMP = 68;
  const genFluxPath = $derived(Array.from({ length: 81 }, (_, i) => {
    const u = i / 80, ph = u * Math.PI * 2;
    return `${i ? 'L' : 'M'}${(X0 + u * (X1 - X0)).toFixed(1)} ${(YMID - Math.cos(ph) * AMP).toFixed(1)}`;
  }).join(' '));
  const genEmfPath = $derived(Array.from({ length: 81 }, (_, i) => {
    const u = i / 80, ph = u * Math.PI * 2;
    return `${i ? 'L' : 'M'}${(X0 + u * (X1 - X0)).toFixed(1)} ${(YMID - Math.sin(ph) * AMP).toFixed(1)}`;
  }).join(' '));
  const cursorX = $derived(X0 + (((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * (X1 - X0));

  // Streaming oscilloscope paths for interactive magnet mode
  const maxFluxScale = $derived(Math.max(0.25, prefs.N * 0.0034));
  const liveFluxPath = $derived(fluxHist.map((v, i) => {
    const u = i / (BUF_LEN - 1);
    const norm = Math.max(-1, Math.min(1, v / maxFluxScale));
    return `${i ? 'L' : 'M'}${(X0 + u * (X1 - X0)).toFixed(1)} ${(YMID - norm * AMP).toFixed(1)}`;
  }).join(' '));
  const liveEmfPath = $derived(emfHist.map((v, i) => {
    const u = i / (BUF_LEN - 1);
    const norm = Math.max(-1, Math.min(1, v / 3.5));
    return `${i ? 'L' : 'M'}${(X0 + u * (X1 - X0)).toFixed(1)} ${(YMID - norm * AMP).toFixed(1)}`;
  }).join(' '));

  function setAngleDeg(deg: number) {
    playing = false;
    phase = (deg * Math.PI) / 180;
  }

  /* Kernel hooks */
  export function kSetPlaying(on: boolean) { playing = on; }
  export function kReadouts() { return { playing, phase, gen, mag, fluxNow, emfNow }; }
</script>

<main class="layout fl-ind" hidden={off} data-app-workspace-manual={manual ? '' : undefined}>
  <section class="panel stage" aria-label="Electromagnetic induction workbench">
    <div class="stage-head">
      <div class="label-chip">
        <small>Faraday’s &amp; Lenz’s laws</small>
        <span>
          {prefs.mode === 'magnet'
            ? 'Grab & plunge bar magnet through a coil'
            : prefs.mode === 'eddy'
              ? 'Eddy-current braking (Plastic vs Al vs Cu)'
              : 'Rotating AC generator (ε = BANω sin ωt)'}
        </span>
      </div>
      <div class="stage-tools">
        <Seg
          label="Experiment"
          options={[
            ['magnet', 'Magnet & coil', 'Magnet'],
            ['eddy', 'Eddy tubes', 'Eddy'],
            ['generator', 'AC generator', 'Generator'],
          ]}
          bind:value={prefs.mode}
        />
      </div>
    </div>

    <div class="spacebox">
      {#if prefs.mode === 'generator'}
        {#if seen}
          <View3D load={() => import('./induction3d').then((m) => m.InductionScene)} {look} label="3D AC generator. Drag to rotate.">
            <div class="hud tl">
              <b>Induced ε = {signed(emfNow, 2)} V</b>
              <span>Flux linkage NΦ = {fluxNow.toFixed(2)} Wb · θ = {phaseDeg.toFixed(0)}°</span>
            </div>
            <div class="hud tr">
              <span>Blue (+ε): + direction · Amber (−ε): reversed</span>
            </div>
            <div class="hud bl">Peak e.m.f. occurs at θ = 90° / 270° where NΦ = 0 but d(NΦ)/dt is steepest</div>
          </View3D>
        {:else}
          <div class="space"></div>
        {/if}
      {:else}
        <LenzWorkbench
          bind:this={workbench}
          mode={prefs.mode}
          turns={prefs.N}
          polarity={prefs.polarity ?? 1}
          hidden={off}
          onSample={onWorkbenchSample}
        />
        {#if prefs.mode === 'magnet'}
          <div class="hud tl">
            <b>Induced ε = {signed(emfNow, 2)} V</b>
            <span>Flux linkage NΦ = {fluxNow.toFixed(2)} Wb · {Math.abs(liveSample.v) < 0.05 ? 'Stationary → ε = 0' : 'Moving → cutting flux!'}</span>
          </div>
          <div class="hud tr">
            <span>Induced coil N/S poles oppose your motion (Lenz’s law)</span>
          </div>
        {:else}
          <div class="hud tl">
            <b>Eddy-current braking</b>
            <span>Higher conductivity σ → larger eddy currents → slower fall</span>
          </div>
          <div class="hud tr">
            <span>Click canvas or “Drop magnets” to release all three</span>
          </div>
        {/if}
      {/if}
    </div>

    {#if prefs.mode === 'magnet'}
      <div class="playbar">
        <button type="button" class="btn primary" onclick={() => workbench?.plunge(3.2)}>Plunge fast →</button>
        <button type="button" class="btn" onclick={() => workbench?.plunge(1.1)}>Plunge slow →</button>
        <button type="button" class="chip" class:on={prefs.polarity === -1} onclick={() => (prefs.polarity = prefs.polarity === 1 ? -1 : 1)}>Flip N ↔ S</button>
        <button type="button" class="btn" onclick={() => workbench?.resetMagnet()}>Reset</button>
      </div>
    {:else if prefs.mode === 'eddy'}
      <div class="playbar">
        <button type="button" class="btn primary" onclick={() => workbench?.dropEddy()}>Drop magnets</button>
        <button type="button" class="btn" onclick={() => workbench?.resetEddy()}>Reset</button>
      </div>
    {:else}
      <div class="playbar">
        <button type="button" class="btn primary playbtn" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
        <label class="ctl scrub">
          <span class="ctl-l">Frequency f <b>{prefs.freq.toFixed(1)} Hz</b></span>
          <input class="slider" type="range" min="0.2" max="2.5" step="0.1" bind:value={prefs.freq} />
        </label>
        <label class="ctl scrub">
          <span class="ctl-l">Manual angle θ <b>{phaseDeg.toFixed(0)}°</b></span>
          <input class="slider" type="range" min="0" max="360" step="5" value={phaseDeg} oninput={(e) => setAngleDeg(Number((e.currentTarget as HTMLInputElement).value))} />
        </label>
        <button type="button" class="btn" onclick={() => setAngleDeg(0)}>0° (Max NΦ)</button>
        <button type="button" class="btn" onclick={() => setAngleDeg(90)}>90° (Peak ε)</button>
      </div>
    {/if}

    {#if prefs.mode !== 'eddy'}
      <div class="fl-trace">
        <div class="ph">
          <h2>
            {prefs.mode === 'magnet'
              ? 'Live oscilloscope: Flux linkage NΦ (blue) & induced e.m.f. ε (red)'
              : 'Flux linkage NΦ (blue) & induced e.m.f. ε (red)'}
          </h2>
        </div>
        <div class="plotbox">
          <svg viewBox="0 0 560 212" class="fl-svg" role="img" aria-label="Flux linkage and induced emf waveforms">
            <line class="ax" x1={X0} x2={X1} y1={YMID} y2={YMID} />
            <line class="ax" x1={X0} x2={X0} y1="28" y2="194" />
            <text class="axlbl" x="10" y="16">NΦ / ε</text>
            <text class="axlbl" x={X0 - 8} y={YMID + 4} text-anchor="end">0</text>
            <text class="axlbl" x={X1} y="204" text-anchor="end">
              {prefs.mode === 'magnet' ? 'Time (live streaming →)' : 'One cycle (0 → 2π)'}
            </text>

            <path d={prefs.mode === 'magnet' ? liveFluxPath : genFluxPath} fill="none" stroke="var(--accent)" stroke-width="2.4" />
            <path d={prefs.mode === 'magnet' ? liveEmfPath : genEmfPath} fill="none" stroke="var(--redox)" stroke-width="2.4" />
            {#if prefs.mode === 'generator'}
              <line x1={cursorX} x2={cursorX} y1="28" y2="194" stroke="var(--amph)" stroke-width="1.8" stroke-dasharray="4 3" />
            {/if}
          </svg>
        </div>
      </div>
    {/if}
  </section>

  <aside class="side">
    {#if prefs.mode !== 'eddy'}
      <section class="panel" aria-label="Coil controls">
        <div class="ph"><h2>Coil &amp; field</h2></div>
        {#if !manual}{@render setup1()}{/if}
        <div class="work">
          <div class="eq">ε = −d(NΦ) / dt</div>
          {#if prefs.mode === 'generator'}
            <div class="eq">ε₀ = B A N ω = {prefs.B.toFixed(2)} × {AREA} × {prefs.N} × {(2 * Math.PI * prefs.freq).toFixed(2)} = {gen.peakEmf.toFixed(2)} V</div>
          {:else}
            <div class="eq">Try stopping the magnet right inside the coil: NΦ is huge, yet ε = 0 V!</div>
          {/if}
        </div>
      </section>
    {/if}

    <section class="panel" aria-label="Key facts">
      <div class="ph"><h2>Key facts</h2></div>
      <div class="facts pad">
        <b>Exam points</b>
        <ul>
          {#each IND_FACTS[prefs.mode] as f, i (i)}<li>{f}</li>{/each}
        </ul>
      </div>
    </section>
  </aside>
</main>

{#if manual}
  <SimControls scope="fields:induction" labClass="fl-ind">
    <aside class="side">
      <Card as="section" variant="inset" aria-label="Coil controls">
        <div class="ph"><h2>Coil controls</h2></div>
        {@render setup1()}
      </Card>
    </aside>
  </SimControls>
{/if}

{#snippet setup1()}
  <div class="ctls">
    <label class="ctl">
      <span class="ctl-l">Number of turns N <b>{prefs.N}</b></span>
      <input class="slider" type="range" min="50" max="500" step="25" bind:value={prefs.N} />
    </label>
    {#if prefs.mode === 'generator'}
      <label class="ctl">
        <span class="ctl-l">Magnetic flux density B <b>{prefs.B.toFixed(2)} T</b></span>
        <input class="slider" type="range" min="0.1" max="1.2" step="0.05" bind:value={prefs.B} />
      </label>
    {/if}
  </div>
{/snippet}
