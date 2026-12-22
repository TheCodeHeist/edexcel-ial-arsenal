<script lang="ts" module>
  export interface ElectricPrefs {
    preset: ElectricPresetId;
    view2d: boolean;
    showEquipot: boolean;
    probeX: number;
    probeY: number;
    plateV: number;
    plateD: number;
  }
  export const ELECTRIC_PREFS: ElectricPrefs = {
    preset: 'dipole', view2d: true, showEquipot: true, probeX: 0, probeY: 0.7, plateV: 2.0, plateD: 5.0,
  };
</script>

<script lang="ts">
  import OptionStrip from '../../components/ui/OptionStrip.svelte';
  import SimControlsDrawer from '../../components/ui/SimControlsDrawer.svelte';
  /* Electric Fields: interactive 2D drag-and-drop charge sandbox + 3D radial/dipole/like-charge & uniform parallel plates (WPH14). */
  import View3D from './View3D.svelte';
  import ElectricSandbox from './ElectricSandbox.svelte';
  import type { ElectricLook } from './electric3d';
  import { ELECTRIC_PRESETS, evalRadial, type ElectricPresetId, type PointCharge } from './electric';
  import { sci, signed } from './consts';
  import { isReducedMotion } from '../../lib/perf';

  let { prefs, hidden: off = false, phoneDrawer = false, stats = $bindable([]) }: {
    prefs: ElectricPrefs; hidden?: boolean; phoneDrawer?: boolean; stats?: [string, string | number][];
  } = $props();

  let seen = $state(false);
  $effect(() => { if (!off) seen = true; });
  let playing = $state(!isReducedMotion());
  let custom = $state<PointCharge[] | null>(null);
  let selectedIdx = $state<number | null>(0);
  let sandboxCmp = $state<ElectricSandbox>();

  // Local mutable copy of charges for direct 2D dragging
  let liveCharges = $state<PointCharge[]>(
    ELECTRIC_PRESETS.find((p) => p.id === ELECTRIC_PREFS.preset)!.charges.map((c) => ({ ...c }))
  );
  let syncedKey = $state<string>(ELECTRIC_PREFS.preset);

  const preset = $derived(ELECTRIC_PRESETS.find((p) => p.id === prefs.preset) ?? ELECTRIC_PRESETS[0]);
  const activeMode = $derived<'radial' | 'plates'>(custom ? 'radial' : preset.mode);
  const view2d = $derived(prefs.view2d ?? true);

  // Sync liveCharges when switching preset or custom via Kernel
  $effect(() => {
    const k = custom ? 'custom' : preset.id;
    if (custom) {
      liveCharges = custom.map((c) => ({ ...c }));
      syncedKey = 'custom';
    } else if (k !== syncedKey) {
      liveCharges = preset.charges.map((c) => ({ ...c }));
      selectedIdx = liveCharges.length ? 0 : null;
      syncedKey = k;
      sandboxCmp?.clearTestCharge();
    }
  });

  const activeCharges = $derived<PointCharge[]>(activeMode === 'radial' ? liveCharges : []);
  const activeName = $derived(custom ? `Custom (${activeCharges.length} charge${activeCharges.length === 1 ? '' : 's'})` : preset.name);
  const lookKey = $derived(custom ? 'custom:' + activeCharges.map((c) => `${c.qMicro}@${c.x.toFixed(2)},${c.y.toFixed(2)}`).join('|') : preset.id);
  const probe = $derived(evalRadial(activeCharges, prefs.probeX, prefs.probeY));
  const plateE = $derived((prefs.plateV * 1000) / (prefs.plateD / 100)); // V m⁻¹
  const selectedCharge = $derived(selectedIdx !== null ? liveCharges[selectedIdx] ?? null : null);

  const look = $derived<ElectricLook>({
    key: lookKey,
    mode: activeMode,
    charges: activeCharges,
    showEquipot: prefs.showEquipot,
    probeX: prefs.probeX,
    probeY: prefs.probeY,
    plateV: prefs.plateV,
    plateD: prefs.plateD,
    playing,
  });

  function markCustom() {
    if (!custom) custom = liveCharges.map((c) => ({ ...c }));
    else custom = liveCharges.map((c) => ({ ...c }));
  }

  function addCharge(qMicro: number) {
    if (liveCharges.length >= 6) return;
    const offsets: [number, number][] = [[0, 1.1], [0, -1.1], [-2.1, 0.9], [2.1, -0.9], [-1.2, -1.2], [1.2, 1.2]];
    const [x, y] = offsets[liveCharges.length % offsets.length];
    liveCharges = [...liveCharges, { x, y, qMicro }];
    selectedIdx = liveCharges.length - 1;
    markCustom();
  }

  function removeSelectedCharge() {
    if (selectedIdx === null || liveCharges.length <= 1) return;
    liveCharges = liveCharges.filter((_, i) => i !== selectedIdx);
    selectedIdx = 0;
    markCustom();
  }

  function setSelectedQ(q: number) {
    if (selectedIdx === null || !liveCharges[selectedIdx]) return;
    const val = q === 0 ? 1 : q;
    liveCharges[selectedIdx].qMicro = val;
    markCustom();
  }

  $effect(() => {
    if (activeMode === 'radial') {
      stats = probe.insideCharge
        ? [['|E| at probe', '—'], ['V at probe', '—']]
        : [
            ['|E| at probe', `${sci(probe.eMag, 3)} N C⁻¹`],
            ['V at probe', `${sci(probe.v, 3)} V`],
          ];
    } else {
      stats = [
        ['E = V / d', `${sci(plateE, 3)} V m⁻¹`],
        ['V', `${prefs.plateV.toFixed(1)} kV`],
        ['d', `${prefs.plateD.toFixed(1)} cm`],
      ];
    }
  });

  /* Kernel hooks */
  export function kSetPreset(id: ElectricPresetId) { custom = null; prefs.preset = id; syncedKey = ''; }
  export function kSetCustom(charges: PointCharge[] | null) {
    custom = charges && charges.length ? charges : null;
    if (custom) liveCharges = custom.map((c) => ({ ...c }));
  }
  export function kAddCharge(c: PointCharge, clear = false) {
    const base = clear ? [] : (custom ?? (preset.mode === 'radial' ? liveCharges.map((x) => ({ ...x })) : []));
    custom = [...base.slice(-5), c];
    liveCharges = custom.map((x) => ({ ...x }));
  }
  export function kSetPlaying(on: boolean) { playing = on; }
  export function kReadouts() {
    return { playing, custom: custom !== null, activeMode, activeCharges, activeName, preset, probe, plateE };
  }
</script>

<main class="layout fl-elec fields-mobile-stage" hidden={off} data-shared-sim-drawer={phoneDrawer && !off ? "" : undefined}>
  <section class="panel stage" aria-label="Electric field">
    <div class="stage-head">
      <div class="label-chip">
        <small>{activeMode === 'radial' ? 'Radial Coulomb field' : 'Uniform parallel plates'}</small>
        <span>{activeName}</span>
      </div>
      <div class="stage-tools">
        {#if activeMode === 'radial'}
          <button type="button" class="chip" class:on={view2d} aria-pressed={phoneDrawer && !off ? (view2d) : undefined} onclick={() => (prefs.view2d = !view2d)}>{view2d ? '2D Sandbox' : '3D View'}</button>
        {/if}
        <button type="button" class="chip" class:on={prefs.showEquipot} aria-pressed={phoneDrawer && !off ? (prefs.showEquipot) : undefined} onclick={() => (prefs.showEquipot = !prefs.showEquipot)}>Equipotentials</button>
        {#if activeMode === 'plates'}
          <button type="button" class="btn" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
        {/if}
      </div>
    </div>

    {#snippet pickerOptions1()}
      {#each ELECTRIC_PRESETS as p (p.id)}
        <button type="button" class="chip" class:on={!custom && prefs.preset === p.id} aria-pressed={phoneDrawer && !off ? (!custom && prefs.preset === p.id) : undefined} onclick={() => { custom = null; prefs.preset = p.id; syncedKey = ''; }}>{p.name}</button>
      {/each}
    {/snippet}
    {#if phoneDrawer && !off}
      <OptionStrip label="Choose charge arrangement">{@render pickerOptions1()}</OptionStrip>
    {:else}
      <div class="picker" role="group" aria-label="Choose charge arrangement">{@render pickerOptions1()}</div>
    {/if}

    <div class="spacebox">
      {#if activeMode === 'radial' && view2d}
        <ElectricSandbox
          bind:this={sandboxCmp}
          bind:charges={liveCharges}
          bind:selectedIdx
          bind:probeX={prefs.probeX}
          bind:probeY={prefs.probeY}
          showEquipot={prefs.showEquipot}
          hidden={off}
          onMutate={markCustom}
        />
        <div class="hud tl">
          <b>{activeName}</b>
          <span>
            {#if probe.insideCharge}
              Probe inside charge sphere
            {:else if probe.eMag < 2e4}
              Neutral point! |E| ≈ 0 · V = {sci(probe.v, 3)} V
            {:else}
              |E| = {sci(probe.eMag, 3)} N C⁻¹ · V = {sci(probe.v, 3)} V
            {/if}
          </span>
        </div>
        <div class="hud tr">
          <span>Drag charges &amp; yellow +q probe directly</span>
          <span>Dashed = equipotentials (90° to field lines)</span>
        </div>
      {:else if seen}
        <View3D load={() => import('./electric3d').then((m) => m.ElectricScene)} {look} label="3D electric field. Drag to rotate.">
          <div class="hud tl">
            <b>{activeName}</b>
            <span>
              {#if activeMode === 'radial'}
                {#if probe.insideCharge}
                  Probe inside charge sphere
                {:else}
                  |E| = {sci(probe.eMag, 3)} N C⁻¹ · V = {sci(probe.v, 3)} V
                {/if}
              {:else}
                E = V / d = {sci(plateE, 3)} V m⁻¹
              {/if}
            </span>
          </div>
          <div class="hud tr">
            <span>Red = +Q · Blue = −Q</span>
            <span>{activeMode === 'radial' ? 'Yellow dot = + test probe' : 'Green beam = electron'}</span>
          </div>
          <div class="hud bl">Field lines always cross equipotentials at 90° and point from + to −</div>
        </View3D>
      {:else}
        <div class="space"></div>
      {/if}
    </div>

    {#if activeMode === 'radial' && view2d}
      <div class="playbar">
        <button type="button" class="btn primary" disabled={liveCharges.length >= 6} onclick={() => addCharge(2)}>+ Add +Q</button>
        <button type="button" class="btn" disabled={liveCharges.length >= 6} onclick={() => addCharge(-2)}>+ Add −Q</button>
        <button type="button" class="btn" onclick={() => sandboxCmp?.releaseTestCharge(1)}>Release +q</button>
        <button type="button" class="btn" onclick={() => sandboxCmp?.releaseTestCharge(-1)}>Release −q</button>
        <button type="button" class="btn" disabled={selectedIdx === null || liveCharges.length <= 1} onclick={removeSelectedCharge}>Remove</button>
      </div>
    {/if}
  </section>

  {#if !phoneDrawer || off}
    {@render sideControls()}
  {/if}
</main>

<SimControlsDrawer scope="fields-electric" active={phoneDrawer && !off} controls={drawerContent} />

{#snippet drawerContent()}
  <div class="fields-drawer-content fl-elec">
    {@render sideControls()}
  </div>
{/snippet}

{#snippet sideControls()}
  <aside class="side">
    <section class="panel" aria-label="Field controls">
      <div class="ph"><h2>{activeMode === 'radial' ? 'Charges & test probe (+q)' : 'Parallel plates'}</h2></div>
      <div class="ctls">
        {#if activeMode === 'radial'}
          {#if view2d && selectedCharge}
            <label class="ctl">
              <span class="ctl-l">Selected charge Q <b>{selectedCharge.qMicro > 0 ? '+' : '−'}{Math.abs(selectedCharge.qMicro)} μC</b></span>
              <input class="slider" type="range" min="-6" max="6" step="1" value={selectedCharge.qMicro} oninput={(e) => setSelectedQ(Number((e.currentTarget as HTMLInputElement).value))} />
            </label>
          {/if}
          <label class="ctl">
            <span class="ctl-l">Probe x <b>{signed(prefs.probeX * 10, 0)} cm</b></span>
            <input class="slider" type="range" min="-2.8" max="2.8" step="0.1" bind:value={prefs.probeX} />
          </label>
          <label class="ctl">
            <span class="ctl-l">Probe y <b>{signed(prefs.probeY * 10, 0)} cm</b></span>
            <input class="slider" type="range" min="-1.8" max="1.8" step="0.1" bind:value={prefs.probeY} />
          </label>
          {#if activeCharges.length >= 2}
            <button type="button" class="btn" onclick={() => { prefs.probeX = 0; prefs.probeY = 0; }}>Place probe at midpoint (0, 0)</button>
          {/if}
        {:else}
          <label class="ctl">
            <span class="ctl-l">Potential difference V <b>{prefs.plateV.toFixed(1)} kV</b></span>
            <input class="slider" type="range" min="0.5" max="5.0" step="0.5" bind:value={prefs.plateV} />
          </label>
          <label class="ctl">
            <span class="ctl-l">Plate separation d <b>{prefs.plateD.toFixed(1)} cm</b></span>
            <input class="slider" type="range" min="2.0" max="10.0" step="0.5" bind:value={prefs.plateD} />
          </label>
        {/if}
      </div>
    </section>

    <section class="panel" aria-label="Readings and facts">
      <div class="ph"><h2>Readings &amp; key facts</h2></div>
      {#if activeMode === 'radial'}
        <dl class="reads pad">
          <div><dt>Field strength |E|</dt><dd>{probe.insideCharge ? '— (inside charge)' : `${sci(probe.eMag, 3)} N C⁻¹`}</dd></div>
          <div><dt>Potential V</dt><dd>{probe.insideCharge ? '— (inside charge)' : `${sci(probe.v, 3)} V`}</dd></div>
        </dl>
      {:else}
        <dl class="reads pad">
          <div><dt>Uniform E = V/d</dt><dd>{sci(plateE, 3)} V m⁻¹</dd></div>
          <div><dt>Force on e⁻</dt><dd>{sci(plateE * 1.6e-19, 3)} N</dd></div>
        </dl>
      {/if}
      <p class="note pad">{preset.note}</p>
      <div class="facts pad">
        <b>Key facts</b>
        <ul>
          {#each preset.facts as f, i (i)}<li>{f}</li>{/each}
        </ul>
      </div>
    </section>
  </aside>
{/snippet}
