<script lang="ts" module>
  export interface MagPrefs {
    mode: MagMode;
    motorSub: 'catapult' | 'dcmotor' | '3d';
    commutator: boolean;
    preset: MagPresetId;
    B: number;
    I: number;
    L: number;
    angle: number;
    revI: boolean;
    revB: boolean;
    showLines: boolean;
    gridMode: 'compass' | 'filings' | 'none';
    showProbe: boolean;
  }
  export const MAG_PREFS: MagPrefs = {
    mode: 'sandbox',
    motorSub: 'catapult',
    commutator: true,
    preset: 'repel',
    B: 0.5,
    I: 4.0,
    L: 0.4,
    angle: 90,
    revI: false,
    revB: false,
    showLines: true,
    gridMode: 'compass',
    showProbe: true,
  };
</script>

<script lang="ts">
  import OptionStrip from '../../components/ui/OptionStrip.svelte';
  import SimControlsDrawer from '../../components/ui/SimControlsDrawer.svelte';
  /* Magnetic Fields & Motor Effect: interactive 2D bar-magnet field sandbox + 3D F = BIL sin θ, straight wire & solenoid (WPH14). */
  import View3D from './View3D.svelte';
  import MagSandbox from './MagSandbox.svelte';
  import CatapultMotor from './CatapultMotor.svelte';
  import Seg from '../../components/ui/Seg.svelte';
  import type { MagLook } from './magnetic3d';
  import {
    motorForce, MAG_FACTS, MAG_PRESETS, evalMagField,
    type MagMode, type MagPresetId, type BarMagnet,
  } from './magnetic';

  let { prefs, hidden: off = false, phoneDrawer = false, stats = $bindable([]) }: {
    prefs: MagPrefs; hidden?: boolean; phoneDrawer?: boolean; stats?: [string, string | number][];
  } = $props();

  let seen = $state(false);
  $effect(() => { if (!off) seen = true; });
  let catapultCmp = $state<CatapultMotor>();
  let motorPlaying = $state(true);
  const motorSub = $derived(prefs.motorSub ?? 'catapult');
  const commutatorOn = $derived(prefs.commutator ?? true);

  // Sandbox state
  let nextId = 1;
  function loadPreset(id: MagPresetId): { magnets: BarMagnet[]; probe: [number, number] } {
    const p = MAG_PRESETS.find((x) => x.id === id) ?? MAG_PRESETS[0];
    return {
      magnets: p.magnets.map((m) => ({ ...m, id: nextId++ })),
      probe: [p.probe[0], p.probe[1]],
    };
  }

  const init = loadPreset(MAG_PREFS.preset);
  let magnets = $state<BarMagnet[]>(init.magnets);
  let selectedId = $state<number | null>(init.magnets[0]?.id ?? null);
  let probe = $state<[number, number]>(init.probe);
  let loadedPresetId = $state<MagPresetId>(MAG_PREFS.preset);
  $effect(() => {
    const p = prefs.preset ?? MAG_PREFS.preset;
    if (p !== loadedPresetId) {
      loadedPresetId = p;
      const loaded = loadPreset(p);
      magnets = loaded.magnets;
      probe = loaded.probe;
      selectedId = loaded.magnets[0]?.id ?? null;
    }
  });

  function selectPreset(id: MagPresetId) {
    prefs.preset = id;
    const loaded = loadPreset(id);
    magnets = loaded.magnets;
    probe = loaded.probe;
    selectedId = loaded.magnets[0]?.id ?? null;
  }

  function addMagnet() {
    if (magnets.length >= 4) return;
    const offsets: [number, number][] = [[0, 1.4], [0, -1.4], [-2.2, 1.3], [2.2, -1.3]];
    const [x, y] = offsets[magnets.length % offsets.length];
    const m: BarMagnet = { id: nextId++, x, y, angle: 0, strength: 1 };
    magnets = [...magnets, m];
    selectedId = m.id;
  }

  function removeSelected() {
    if (selectedId === null || magnets.length <= 1) return;
    magnets = magnets.filter((m) => m.id !== selectedId);
    selectedId = magnets[0]?.id ?? null;
  }

  function flipSelected() {
    const m = magnets.find((x) => x.id === selectedId);
    if (m) m.angle = ((m.angle + Math.PI) % (Math.PI * 2));
  }

  function rotateSelected(deg: number) {
    const m = magnets.find((x) => x.id === selectedId);
    if (m) m.angle = m.angle + (deg * Math.PI) / 180;
  }

  const selectedMag = $derived(magnets.find((m) => m.id === selectedId) ?? null);
  const probeField = $derived(evalMagField(magnets, probe[0], probe[1]));
  const probeDeg = $derived(((Math.atan2(probeField.by, probeField.bx) * 180) / Math.PI + 360) % 360);
  const isNeutral = $derived(!probeField.inside && probeField.bMag < 1.2);
  const activePreset = $derived(MAG_PRESETS.find((x) => x.id === prefs.preset) ?? MAG_PRESETS[0]);

  const F = $derived(motorForce(prefs.B, prefs.I, prefs.L, prefs.angle));
  const fDirLabel = $derived(
    prefs.angle === 0 ? 'Zero (wire parallel to B)' :
    (prefs.revI !== prefs.revB ? 'Downward (−y)' : 'Upward (+y)')
  );

  const look = $derived<MagLook>({
    mode: prefs.mode === 'sandbox' ? 'motor' : prefs.mode,
    B: prefs.B, I: prefs.I, angle: prefs.angle, revI: prefs.revI, revB: prefs.revB,
  });

  $effect(() => {
    stats = prefs.mode === 'sandbox'
      ? [
          ['Magnets', magnets.length],
          ['|B| at compass', probeField.inside ? 'Inside magnet' : `${probeField.bMag.toFixed(1)} mT`],
          ['State', isNeutral ? 'Neutral point!' : `${probeDeg.toFixed(0)}°`],
        ]
      : prefs.mode === 'motor'
        ? [['Force F', `${F.toFixed(2)} N`], ['Angle θ', `${prefs.angle}°`], ['Direction', fDirLabel]]
        : [['Mode', prefs.mode === 'wire' ? 'Straight wire' : 'Solenoid'], ['Current', prefs.revI ? 'Reversed' : 'Forward']];
  });

  /* Kernel hooks */
  export function kReadouts() { return { F, fDirLabel, magnets: magnets.length, probeB: probeField.bMag, isNeutral }; }
</script>

<main class="layout fl-mag fields-mobile-stage" hidden={off} data-shared-sim-drawer={phoneDrawer && !off ? "" : undefined}>
  <section class="panel stage" aria-label="Magnetic field apparatus">
    <div class="stage-head">
      <div class="label-chip">
        <small>Magnetic fields &amp; motor effect</small>
        <span>
          {prefs.mode === 'sandbox'
            ? 'Interactive bar-magnet field sandbox'
            : prefs.mode === 'motor'
              ? 'F = BIL sin θ (Fleming’s Left-Hand Rule)'
              : prefs.mode === 'wire'
                ? 'Straight wire (right-hand grip)'
                : 'Solenoid field'}
        </span>
      </div>
      <div class="stage-tools">
        <Seg
          label="View"
          options={[
            ['sandbox', 'Magnet sandbox', 'Sandbox'],
            ['motor', 'F = BIL', 'Motor'],
            ['wire', 'Wire', 'Wire'],
            ['solenoid', 'Solenoid', 'Solenoid'],
          ]}
          bind:value={prefs.mode}
        />
      </div>
    </div>

    {#if prefs.mode === 'sandbox'}
      {#snippet pickerOptions1()}
        {#each MAG_PRESETS as p (p.id)}
          <button type="button" class="chip" class:on={prefs.preset === p.id} aria-pressed={phoneDrawer && !off ? (prefs.preset === p.id) : undefined} onclick={() => selectPreset(p.id)}>{p.name}</button>
        {/each}
      {/snippet}
      {#if phoneDrawer && !off}
        <OptionStrip label="Choose magnet arrangement">{@render pickerOptions1()}</OptionStrip>
      {:else}
        <div class="picker" role="group" aria-label="Choose magnet arrangement">{@render pickerOptions1()}</div>
      {/if}

      <div class="spacebox">
        <MagSandbox
          bind:magnets
          bind:selectedId
          bind:probe
          showLines={prefs.showLines}
          gridMode={prefs.gridMode}
          showProbe={prefs.showProbe}
        />
        <div class="hud tl">
          <b>
            {#if probeField.inside}
              Compass inside magnet
            {:else if isNeutral}
              Neutral point (B ≈ 0 mT)
            {:else}
              |B| = {probeField.bMag.toFixed(1)} mT · {probeDeg.toFixed(0)}°
            {/if}
          </b>
          <span>Drag magnets to move · drag yellow handle to rotate · drag compass to probe</span>
        </div>
        <div class="hud tr">
          <span>Red = North (N) · Blue = South (S)</span>
          <span>Field lines run N → S</span>
        </div>
      </div>

      <div class="playbar">
        <button type="button" class="btn primary" disabled={magnets.length >= 4} onclick={addMagnet}>+ Add magnet</button>
        <button type="button" class="btn" disabled={!selectedMag} onclick={flipSelected}>Flip N ↔ S</button>
        <button type="button" class="btn" disabled={!selectedMag} onclick={() => rotateSelected(45)}>Rotate 45°</button>
        <button type="button" class="btn" disabled={!selectedMag || magnets.length <= 1} onclick={removeSelected}>Remove</button>
        <button type="button" class="chip" class:on={prefs.showLines} aria-pressed={phoneDrawer && !off ? (prefs.showLines) : undefined} onclick={() => (prefs.showLines = !prefs.showLines)}>Field lines</button>
        <button
          type="button"
          class="chip"
          class:on={prefs.gridMode !== 'none'}
          onclick={() => (prefs.gridMode = prefs.gridMode === 'compass' ? 'filings' : prefs.gridMode === 'filings' ? 'none' : 'compass')}
        >
          Grid: {prefs.gridMode === 'compass' ? 'Compasses' : prefs.gridMode === 'filings' ? 'Iron filings' : 'Off'}
        </button>
        <button type="button" class="chip" class:on={prefs.showProbe} aria-pressed={phoneDrawer && !off ? (prefs.showProbe) : undefined} onclick={() => (prefs.showProbe = !prefs.showProbe)}>Test compass</button>
      </div>
    {:else if prefs.mode === 'motor'}
      {#snippet pickerOptions2()}
        <button type="button" class="chip" class:on={motorSub === 'catapult'} aria-pressed={phoneDrawer && !off ? (motorSub === 'catapult') : undefined} onclick={() => (prefs.motorSub = 'catapult')}>Catapult field</button>
        <button type="button" class="chip" class:on={motorSub === 'dcmotor'} aria-pressed={phoneDrawer && !off ? (motorSub === 'dcmotor') : undefined} onclick={() => (prefs.motorSub = 'dcmotor')}>DC motor &amp; commutator</button>
        <button type="button" class="chip" class:on={motorSub === '3d'} aria-pressed={phoneDrawer && !off ? (motorSub === '3d') : undefined} onclick={() => (prefs.motorSub = '3d')}>3D F = BIL sin θ</button>
      {/snippet}
      {#if phoneDrawer && !off}
        <OptionStrip label="Motor effect view">{@render pickerOptions2()}</OptionStrip>
      {:else}
        <div class="picker" role="group" aria-label="Motor effect view">{@render pickerOptions2()}</div>
      {/if}

      <div class="spacebox">
        {#if motorSub !== '3d'}
          <CatapultMotor
            bind:this={catapultCmp}
            view={motorSub}
            B={prefs.B}
            I={prefs.I}
            revI={prefs.revI}
            revB={prefs.revB}
            commutator={commutatorOn}
            hidden={off}
          />
          <div class="hud tl">
            <b>{motorSub === 'catapult' ? `Catapult force F = ${(prefs.B * prefs.I * prefs.L).toFixed(2)} N` : commutatorOn ? 'DC motor: continuous torque' : 'No commutator: oscillates & stalls'}</b>
            <span>{motorSub === 'catapult' ? 'Crowded lines push the wire toward the weaker-field side' : 'Drag coil arms or toggle the split-ring commutator below'}</span>
          </div>
        {:else if seen}
          <View3D load={() => import('./magnetic3d').then((m) => m.MagneticScene)} {look} label="3D magnetic field apparatus. Drag to rotate.">
            <div class="hud tl">
              <b>F = {F.toFixed(2)} N</b>
              <span>{fDirLabel}</span>
            </div>
            <div class="hud tr">
              <span>Blue = B (N → S)</span>
              <span>Amber = Current I · Green = Force F</span>
            </div>
            <div class="hud bl">Drag to rotate · reverse I or B below to verify Fleming’s Left-Hand Rule</div>
          </View3D>
        {:else}
          <div class="space"></div>
        {/if}
      </div>

      <div class="playbar">
        {#if motorSub === 'catapult'}
          <button type="button" class="btn primary" onclick={() => catapultCmp?.releaseWire()}>Release wire</button>
          <button type="button" class="btn" onclick={() => catapultCmp?.resetWire()}>Reset wire</button>
        {:else if motorSub === 'dcmotor'}
          <button type="button" class="btn primary" onclick={() => (motorPlaying = catapultCmp?.toggleMotorPlay() ?? !motorPlaying)}>{motorPlaying ? 'Pause' : 'Play'}</button>
          <button type="button" class="chip" class:on={commutatorOn} aria-pressed={phoneDrawer && !off ? (commutatorOn) : undefined} onclick={() => (prefs.commutator = !commutatorOn)}>Split-ring commutator: {commutatorOn ? 'ON' : 'OFF'}</button>
          <button type="button" class="btn" onclick={() => catapultCmp?.kickMotor()}>Kick coil</button>
        {/if}
        <button type="button" class="chip" class:on={prefs.revI} aria-pressed={phoneDrawer && !off ? (prefs.revI) : undefined} onclick={() => (prefs.revI = !prefs.revI)}>Reverse current I</button>
        <button type="button" class="chip" class:on={prefs.revB} aria-pressed={phoneDrawer && !off ? (prefs.revB) : undefined} onclick={() => (prefs.revB = !prefs.revB)}>Swap N / S poles</button>
      </div>
    {:else}
      <div class="spacebox">
        {#if seen}
          <View3D load={() => import('./magnetic3d').then((m) => m.MagneticScene)} {look} label="3D magnetic field apparatus. Drag to rotate.">
            <div class="hud tl">
              <b>{prefs.mode === 'wire' ? 'Circular B-field rings' : 'Uniform internal B-field'}</b>
              <span>Blue arrows show B-field direction</span>
            </div>
            <div class="hud tr">
              <span>Blue = B (N → S)</span>
              <span>Amber = Current I</span>
            </div>
            <div class="hud bl">Drag to rotate · reverse I below to test the right-hand grip rule</div>
          </View3D>
        {:else}
          <div class="space"></div>
        {/if}
      </div>

      <div class="playbar">
        <button type="button" class="chip" class:on={prefs.revI} aria-pressed={phoneDrawer && !off ? (prefs.revI) : undefined} onclick={() => (prefs.revI = !prefs.revI)}>Reverse current I</button>
      </div>
    {/if}
  </section>

  {#if !phoneDrawer || off}
    {@render sideControls()}
  {/if}
</main>

<SimControlsDrawer scope="fields-magnetic" active={phoneDrawer && !off} controls={drawerContent} />

{#snippet drawerContent()}
  <div class="fields-drawer-content fl-mag">
    {@render sideControls()}
  </div>
{/snippet}

{#snippet sideControls()}
  <aside class="side">
    {#if prefs.mode === 'sandbox'}
      <section class="panel" aria-label="Selected magnet controls">
        <div class="ph"><h2>Selected magnet &amp; compass</h2></div>
        <div class="ctls">
          {#if selectedMag}
            <label class="ctl">
              <span class="ctl-l">Magnet strength <b>{selectedMag.strength.toFixed(1)}×</b></span>
              <input class="slider" type="range" min="0.5" max="2.0" step="0.1" bind:value={selectedMag.strength} />
            </label>
            <div class="fl-btnrow">
              <button type="button" class="btn" onclick={() => rotateSelected(-90)}>−90°</button>
              <button type="button" class="btn" onclick={() => rotateSelected(90)}>+90°</button>
              <button type="button" class="btn" onclick={flipSelected}>Flip N ↔ S</button>
            </div>
          {:else}
            <p class="note">Click any bar magnet on the bench to adjust its strength or rotation.</p>
          {/if}
        </div>
        <dl class="reads pad">
          <div><dt>Compass |B|</dt><dd class:fl-neutral={isNeutral}>{probeField.inside ? 'Inside magnet' : `${probeField.bMag.toFixed(2)} mT`}</dd></div>
          <div><dt>Field angle</dt><dd>{probeField.inside || isNeutral ? '—' : `${probeDeg.toFixed(0)}°`}</dd></div>
        </dl>
        <p class="note pad">{activePreset.note}</p>
      </section>
    {:else if prefs.mode === 'motor'}
      <section class="panel" aria-label="Motor controls">
        <div class="ph"><h2>Variables</h2></div>
        <div class="ctls">
          <label class="ctl">
            <span class="ctl-l">Flux density B <b>{prefs.B.toFixed(2)} T</b></span>
            <input class="slider" type="range" min="0.1" max="1.5" step="0.05" bind:value={prefs.B} />
          </label>
          <label class="ctl">
            <span class="ctl-l">Current I <b>{prefs.I.toFixed(1)} A</b></span>
            <input class="slider" type="range" min="0.5" max="10" step="0.5" bind:value={prefs.I} />
          </label>
          <label class="ctl">
            <span class="ctl-l">Wire length in field L <b>{prefs.L.toFixed(2)} m</b></span>
            <input class="slider" type="range" min="0.1" max="1.0" step="0.05" bind:value={prefs.L} />
          </label>
          <label class="ctl">
            <span class="ctl-l">Angle θ between I and B <b>{prefs.angle}°</b></span>
            <input class="slider" type="range" min="0" max="90" step="5" bind:value={prefs.angle} />
          </label>
        </div>
        <div class="work">
          <div class="eq">F = B I L sin θ = {prefs.B.toFixed(2)} × {prefs.I.toFixed(1)} × {prefs.L.toFixed(2)} × sin({prefs.angle}°) = {F.toFixed(2)} N</div>
        </div>
      </section>
    {/if}

    <section class="panel" aria-label="Key facts">
      <div class="ph"><h2>Key facts</h2></div>
      <div class="facts pad">
        <b>Exam points</b>
        <ul>
          {#each MAG_FACTS[prefs.mode] as f, i (i)}<li>{f}</li>{/each}
        </ul>
      </div>
    </section>
  </aside>
{/snippet}
