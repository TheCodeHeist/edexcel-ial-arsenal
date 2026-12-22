<script lang="ts" module>
  export interface LorentzPrefs {
    mode: 'orbit' | 'selector';
    view2d: boolean;
    revB: boolean;
    particle: ParticleId;
    vScale: number;
    bScale: number;
    eScale: number;
  }
  export const LORENTZ_PREFS: LorentzPrefs = {
    mode: 'orbit', view2d: true, revB: false, particle: 'electron', vScale: 1.0, bScale: 1.0, eScale: 1.0,
  };
</script>

<script lang="ts">
  import OptionStrip from '../../components/ui/OptionStrip.svelte';
  import SimControlsDrawer from '../../components/ui/SimControlsDrawer.svelte';
  /* Charged Particles: interactive 2D click-to-fire Bubble Chamber & Mass Spectrometer + 3D r = mv/BQ & v = E/B (WPH14). */
  import View3D from './View3D.svelte';
  import BubbleChamber from './BubbleChamber.svelte';
  import Seg from '../../components/ui/Seg.svelte';
  import type { LorentzLook } from './lorentz3d';
  import { PARTICLES, cyclotron, type ParticleId } from './lorentz';
  import { sci } from './consts';
  import { isReducedMotion } from '../../lib/perf';

  let { prefs, hidden: off = false, phoneDrawer = false, stats = $bindable([]) }: {
    prefs: LorentzPrefs; hidden?: boolean; phoneDrawer?: boolean; stats?: [string, string | number][];
  } = $props();

  let seen = $state(false);
  $effect(() => { if (!off) seen = true; });
  let playing = $state(!isReducedMotion());
  let chamberCmp = $state<BubbleChamber>();

  const view2d = $derived(prefs.view2d ?? true);
  const revB = $derived(prefs.revB ?? false);
  const p = $derived(PARTICLES[prefs.particle]);
  // One unified physical scale across all particles (v = vScale × 10⁶ m/s, B = bScale × 0.05 T, E = eScale × 5×10⁴ V/m)
  const vPhys = $derived(prefs.vScale * 1e6);
  const bPhys = $derived(prefs.bScale * 0.05);
  const ePhys = $derived(prefs.eScale * 5e4);
  const cyc = $derived(cyclotron(p, vPhys, bPhys));
  const vSel = $derived(ePhys / bPhys);
  const matched = $derived(Math.abs(prefs.eScale - prefs.vScale * prefs.bScale) < 0.08);

  const look = $derived<LorentzLook>({
    mode: prefs.mode, particle: prefs.particle,
    vScale: prefs.vScale, bScale: prefs.bScale, eScale: prefs.eScale, playing,
  });

  $effect(() => {
    stats = prefs.mode === 'orbit'
      ? [['Particle', p.sym], ['Radius r', `${sci(cyc.r, 3)} m`], ['Period T', `${sci(cyc.T, 3)} s`]]
      : [['v', `${sci(vPhys, 3)} m s⁻¹`], ['E / B', `${sci(vSel, 3)} m s⁻¹`], ['Slit', matched ? 'Passes!' : 'Deflected']];
  });

  /* Kernel hooks */
  export function kSetPlaying(on: boolean) { playing = on; }
  export function kBalance() { prefs.eScale = Math.min(4.0, Math.max(0.15, Number((prefs.vScale * prefs.bScale).toFixed(2)))); }
  export function kReadouts() { return { playing, p, vPhys, bPhys, ePhys, cyc, vSel, matched }; }
</script>

<main class="layout fl-lor fields-mobile-stage" hidden={off} data-shared-sim-drawer={phoneDrawer && !off ? "" : undefined}>
  <section class="panel stage" aria-label="Charged particle chamber">
    <div class="stage-head">
      <div class="label-chip">
        <small>{prefs.mode === 'orbit' ? 'Bubble chamber (r = mv/BQ)' : 'Velocity selector & mass spectrometer'}</small>
        <span>{prefs.mode === 'orbit' ? `${p.name} (${p.sym}) · click chamber to fire` : matched ? 'Balanced (v = E/B) → isotopes separate!' : 'Tune E and B so v = E/B passes the slit'}</span>
      </div>
      <div class="stage-tools">
        <button type="button" class="chip" class:on={view2d} aria-pressed={phoneDrawer && !off ? (view2d) : undefined} onclick={() => (prefs.view2d = !view2d)}>{view2d ? '2D Chamber' : '3D View'}</button>
        <Seg label="Mode" options={[['orbit', 'Bubble chamber', 'Chamber'], ['selector', 'Mass spec (v = E/B)', 'Mass spec']]} bind:value={prefs.mode} />
      </div>
    </div>

    {#snippet pickerOptions1()}
      {#each Object.values(PARTICLES) as pt (pt.id)}
        <button type="button" class="chip" class:on={prefs.particle === pt.id} aria-pressed={phoneDrawer && !off ? (prefs.particle === pt.id) : undefined} onclick={() => { prefs.particle = pt.id; if (view2d && prefs.mode === 'orbit') chamberCmp?.fire(pt.id); }}>{pt.name} ({pt.sym})</button>
      {/each}
    {/snippet}
    {#if phoneDrawer && !off}
      <OptionStrip label="Choose a particle">{@render pickerOptions1()}</OptionStrip>
    {:else}
      <div class="picker" role="group" aria-label="Choose a particle">{@render pickerOptions1()}</div>
    {/if}

    <div class="spacebox">
      {#if view2d}
        <BubbleChamber
          bind:this={chamberCmp}
          mode={prefs.mode}
          particle={prefs.particle}
          vScale={prefs.vScale}
          bScale={prefs.bScale}
          eScale={prefs.eScale}
          {revB}
          {playing}
          hidden={off}
        />
        <div class="hud tl">
          <b>{prefs.mode === 'orbit' ? `r = ${sci(cyc.r, 3)} m (${p.sym})` : matched ? 'Balanced: v = E / B' : 'Unbalanced: beam hits slit wall'}</b>
          <span>{prefs.mode === 'orbit' ? 'Click anywhere to fire · compare e⁻, p⁺ and α side-by-side' : 'Heavier isotopes (¹⁴C⁺) curve with a LARGER radius r = mv/BQ'}</span>
        </div>
        <div class="hud tr">
          <span>B-field: {revB ? '⊙ Out of page' : '⊗ Into page'}</span>
          <span>e⁻ curves opposite to p⁺ &amp; α</span>
        </div>
      {:else if seen}
        <View3D load={() => import('./lorentz3d').then((m) => m.LorentzScene)} {look} label="3D charged particle path. Drag to rotate.">
          <div class="hud tl">
            <b>{prefs.mode === 'orbit' ? `r = ${sci(cyc.r, 3)} m` : matched ? 'Balanced: v = E / B' : 'Unbalanced: beam deflected'}</b>
            <span>{prefs.mode === 'orbit' ? 'Green = centripetal F · Amber = velocity v (always 90°)' : `Target speed E/B = ${sci(vSel, 3)} m s⁻¹`}</span>
          </div>
          <div class="hud tr">
            <span>{p.q > 0 ? 'Positive charge' : 'Negative charge (curves opposite way!)'}</span>
            <span>{prefs.mode === 'orbit' ? 'Orbit radius not to scale (e⁻/p⁺ ≈ 1/1836)' : 'Top +V · Bottom −V → E ↓ · B ⊗'}</span>
          </div>
          <div class="hud bl">F = BQv acts perpendicular to v, so speed and kinetic energy stay constant</div>
        </View3D>
      {:else}
        <div class="space"></div>
      {/if}
    </div>

    <div class="playbar">
      <button type="button" class="btn primary playbtn" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
      {#if view2d && prefs.mode === 'orbit'}
        <button type="button" class="btn" onclick={() => chamberCmp?.fire(prefs.particle)}>Fire {p.sym}</button>
        <button type="button" class="btn" onclick={() => chamberCmp?.fireAll()}>Fire all 3 (e⁻, p⁺, α)</button>
        <button type="button" class="chip" class:on={revB} aria-pressed={phoneDrawer && !off ? (revB) : undefined} onclick={() => (prefs.revB = !revB)}>Flip B ({revB ? '⊙' : '⊗'})</button>
        <button type="button" class="btn" onclick={() => chamberCmp?.clearTracks()}>Clear</button>
      {:else if prefs.mode === 'selector'}
        <button type="button" class="btn" onclick={() => (prefs.eScale = Math.min(4.0, Math.max(0.15, Number((prefs.vScale * prefs.bScale).toFixed(2)))))}>Balance (v = E/B)</button>
        {#if view2d}
          <button type="button" class="btn" onclick={() => chamberCmp?.fireIsotopes()}>Pulse ¹²C⁺/¹³C⁺/¹⁴C⁺</button>
          <button type="button" class="btn" onclick={() => chamberCmp?.clearTracks()}>Clear</button>
        {/if}
      {/if}
    </div>
  </section>

  {#if !phoneDrawer || off}
    {@render sideControls()}
  {/if}
</main>

<SimControlsDrawer scope="fields-lorentz" active={phoneDrawer && !off} controls={drawerContent} />

{#snippet drawerContent()}
  <div class="fields-drawer-content fl-lor">
    {@render sideControls()}
  </div>
{/snippet}

{#snippet sideControls()}
  <aside class="side">
    <section class="panel" aria-label="Field parameters">
      <div class="ph"><h2>Controls</h2></div>
      <div class="ctls">
        <label class="ctl">
          <span class="ctl-l">Speed v <b>{sci(vPhys, 3)} m s⁻¹</b></span>
          <input class="slider" type="range" min="0.4" max="2.0" step="0.05" bind:value={prefs.vScale} />
        </label>
        <label class="ctl">
          <span class="ctl-l">Magnetic flux density B <b>{bPhys.toFixed(3)} T</b></span>
          <input class="slider" type="range" min="0.4" max="2.0" step="0.05" bind:value={prefs.bScale} />
        </label>
        {#if prefs.mode === 'selector'}
          <label class="ctl">
            <span class="ctl-l">Electric field E <b>{sci(ePhys, 3)} V m⁻¹</b></span>
            <input class="slider" type="range" min="0.15" max="4.0" step="0.05" bind:value={prefs.eScale} />
          </label>
        {/if}
      </div>
    </section>

    <section class="panel" aria-label="Equations and facts">
      <div class="ph"><h2>Equations &amp; readings</h2></div>
      <dl class="reads pad">
        <div><dt>Magnetic force F</dt><dd>{sci(cyc.F, 3)} N</dd></div>
        <div><dt>Orbit radius r</dt><dd>{sci(cyc.r, 3)} m</dd></div>
        <div><dt>Cyclotron period T</dt><dd>{sci(cyc.T, 3)} s</dd></div>
        <div><dt>Selected speed E/B</dt><dd>{sci(vSel, 3)} m s⁻¹</dd></div>
      </dl>
      <div class="work">
        <div class="eq">BQv = mv² / r  ⇒  r = mv / BQ = p / BQ</div>
        <div class="eq">T = 2πr / v = 2πm / BQ  (independent of speed v!)</div>
      </div>
      <div class="facts pad">
        <b>Key facts</b>
        <ul>
          <li>Magnetic force F = BQv is always perpendicular to velocity v → zero work done → speed is constant and path is circular.</li>
          <li>Opposite charges (e⁻ vs p⁺) deflect in opposite directions.</li>
          <li>In a velocity selector, EQ = BQv gives v = E / B — independent of both mass and charge.</li>
          <li>In a mass spectrometer, ions entering with equal speed v separate by mass-to-charge ratio (r ∝ m/Q).</li>
        </ul>
      </div>
    </section>
  </aside>
{/snippet}
