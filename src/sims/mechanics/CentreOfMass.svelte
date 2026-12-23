<script lang="ts" module>
  import type { LaminaPiece, SolidPiece } from './physics';

  export interface ComPrefs {
    mode: '2d' | '3d';
    preset2d: string;
    pieces2d: LaminaPiece[];
    pivotIdx: 0 | 1 | 2;
    hangView: boolean;
    slopeDeg: number;
    preset3d: string;
    pieces3d: SolidPiece[];
    baseRadius3d: number;
  }

  const L_PRESET_DEFAULT: LaminaPiece[] = [
    { id: 'A', label: 'Left bar', kind: 'rect', x: 0, y: 0, w: 2, h: 6, sign: 1 },
    { id: 'B', label: 'Bottom foot', kind: 'rect', x: 2, y: 0, w: 4, h: 2, sign: 1 },
  ];

  const S_PRESET_DEFAULT: SolidPiece[] = [
    { id: 'Cyl', label: 'Cylinder', kind: 'cylinder', r: 2, h: 4, baseY: 0, dir: 1, sign: 1 },
    { id: 'Cone', label: 'Cone on top', kind: 'cone', r: 2, h: 3, baseY: 4, dir: 1, sign: 1 },
  ];

  export const COM_PREFS: ComPrefs = {
    mode: '2d',
    preset2d: 'lshape',
    pieces2d: L_PRESET_DEFAULT.map((p) => ({ ...p })),
    pivotIdx: 0,
    hangView: false,
    slopeDeg: 20,
    preset3d: 'cone_cyl',
    pieces3d: S_PRESET_DEFAULT.map((p) => ({ ...p })),
    baseRadius3d: 2,
  };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { SimControls } from '../../components/ui/drawer';
  import { watchNextPhone } from '../../lib/watchNextPhone';
  import Seg from '../../components/ui/Seg.svelte';
  import TopicLinks from './TopicLinks.svelte';
  import { fmt, fmtTrim, rad2deg, solveLaminaCoM, solveSolid3DCoM } from './physics';

  let { prefs, hidden: off = false, stats = $bindable([]) }: {
    prefs: ComPrefs;
    hidden?: boolean;
    stats?: [string, string | number][];
  } = $props();

  let nextPhone = $state(false);
  const manualWorkspace = $derived(nextPhone && !off);
  onMount(() => watchNextPhone((active) => { nextPhone = active; }));

  const PRESETS_2D: Record<string, { label: string; pieces: LaminaPiece[]; pivots: { label: string; x: number; y: number }[] }> = {
    lshape: {
      label: 'L-shape lamina',
      pieces: [
        { id: 'A', label: 'Vertical rect', kind: 'rect', x: 0, y: 0, w: 2, h: 6, sign: 1 },
        { id: 'B', label: 'Foot rect', kind: 'rect', x: 2, y: 0, w: 4, h: 2, sign: 1 },
      ],
      pivots: [{ label: '(0, 6) Top-left', x: 0, y: 6 }, { label: '(2, 6) Top-inner', x: 2, y: 6 }, { label: '(6, 2) Toe-tip', x: 6, y: 2 }],
    },
    flag: {
      label: 'Rect + Triangle flag',
      pieces: [
        { id: 'R', label: 'Body', kind: 'rect', x: 0, y: 0, w: 4, h: 3, sign: 1 },
        { id: 'T', label: 'Tip triangle', kind: 'tri', x: 4, y: 0, w: 3, h: 3, sign: 1 },
      ],
      pivots: [{ label: '(0, 3) Top-left', x: 0, y: 3 }, { label: '(4, 3) Apex', x: 4, y: 3 }, { label: '(0, 0) Origin', x: 0, y: 0 }],
    },
    tshape: {
      label: 'T-shape',
      pieces: [
        { id: 'Stem', label: 'Stem', kind: 'rect', x: 2, y: 0, w: 2, h: 4, sign: 1 },
        { id: 'Top', label: 'Crossbar', kind: 'rect', x: 0, y: 4, w: 6, h: 2, sign: 1 },
      ],
      pivots: [{ label: '(0, 6) Top-left', x: 0, y: 6 }, { label: '(6, 6) Top-right', x: 6, y: 6 }, { label: '(2, 0) Base', x: 2, y: 0 }],
    },
    cutout: {
      label: 'Plate with cutout',
      pieces: [
        { id: 'Full', label: 'Main square', kind: 'rect', x: 0, y: 0, w: 6, h: 6, sign: 1 },
        { id: 'Hole', label: 'Removed square', kind: 'rect', x: 3, y: 3, w: 2, h: 2, sign: -1 },
      ],
      pivots: [{ label: '(0, 6) Top-left', x: 0, y: 6 }, { label: '(6, 6) Top-right', x: 6, y: 6 }, { label: '(0, 0) Origin', x: 0, y: 0 }],
    },
  };

  const PRESETS_3D: Record<string, { label: string; baseR: number; pieces: SolidPiece[] }> = {
    cone_cyl: {
      label: 'Cone on Cylinder (M3)',
      baseR: 2,
      pieces: [
        { id: 'Cyl', label: 'Cylinder', kind: 'cylinder', r: 2, h: 4, baseY: 0, dir: 1, sign: 1 },
        { id: 'Cone', label: 'Cone on top', kind: 'cone', r: 2, h: 3, baseY: 4, dir: 1, sign: 1 },
      ],
    },
    toy: {
      label: 'Cone on Hemisphere',
      baseR: 1.5,
      pieces: [
        { id: 'Hemi', label: 'Hemisphere base', kind: 'hemisphere', r: 2, h: 2, baseY: 2, dir: -1, sign: 1 },
        { id: 'Cone', label: 'Cone top', kind: 'cone', r: 2, h: 4, baseY: 2, dir: 1, sign: 1 },
      ],
    },
    hollow_cyl: {
      label: 'Cylinder minus Cone cavity',
      baseR: 2,
      pieces: [
        { id: 'Cyl', label: 'Solid cylinder', kind: 'cylinder', r: 2, h: 5, baseY: 0, dir: 1, sign: 1 },
        { id: 'Cut', label: 'Conical cavity', kind: 'cone', r: 2, h: 3, baseY: 5, dir: -1, sign: -1 },
      ],
    },
    shell_toy: {
      label: 'Hollow shell (Cone + Hemi)',
      baseR: 1.6,
      pieces: [
        { id: 'HShell', label: 'Hemi shell', kind: 'hemi_shell', r: 2, h: 2, baseY: 2, dir: -1, sign: 1 },
        { id: 'CShell', label: 'Conical shell', kind: 'cone_shell', r: 2, h: 3, baseY: 2, dir: 1, sign: 1 },
      ],
    },
  };

  const pivotOpts = $derived(PRESETS_2D[prefs.preset2d]?.pivots ?? PRESETS_2D.lshape.pivots);
  const activePivot = $derived(pivotOpts[prefs.pivotIdx] ?? pivotOpts[0]);

  const com2d = $derived.by(() => solveLaminaCoM(prefs.pieces2d, activePivot, ));
  const com3d = $derived.by(() => solveSolid3DCoM(prefs.pieces3d, prefs.baseRadius3d));

  // Topple check on slope (assuming base lies on y = 0 from xMin to xMax of positive pieces)
  const baseWidth2d = $derived.by(() => {
    const pos = prefs.pieces2d.filter((p) => p.sign > 0 && Math.abs(p.y) < 1e-6);
    if (!pos.length) return 4;
    const xMax = Math.max(...pos.map((p) => p.x + p.w));
    return Math.max(0.5, xMax);
  });
  const topple2dDeg = $derived(com2d.valid && com2d.yBar > 1e-6 ? rad2deg(Math.atan(com2d.xBar / com2d.yBar)) : 90);
  const tips2d = $derived(prefs.slopeDeg > topple2dDeg);

  $effect(() => {
    if (prefs.mode === '2d') {
      stats = [
        ['(x̄, ȳ)', `(${fmt(com2d.xBar, 2)}, ${fmt(com2d.yBar, 2)})`],
        ['Area', fmt(com2d.totalArea, 1)],
        ['Hang tilt', `${fmt(Math.abs(com2d.hangTiltDeg), 1)}°`],
        ['Slope limit', `${fmt(topple2dDeg, 1)}°`],
      ];
    } else {
      stats = [
        ['ȳ (height)', fmt(com3d.yBar, 3)],
        ['Measure', fmt(com3d.totalMeasure, 2)],
        ['Topple α_max', `${fmt(com3d.toppleDeg, 1)}°`],
      ];
    }
  });

  function apply2dPreset(id: string) {
    const p = PRESETS_2D[id];
    if (!p) return;
    prefs.preset2d = id;
    prefs.pieces2d = p.pieces.map((x) => ({ ...x }));
    prefs.pivotIdx = 0;
  }

  function apply3dPreset(id: string) {
    const p = PRESETS_3D[id];
    if (!p) return;
    prefs.preset3d = id;
    prefs.pieces3d = p.pieces.map((x) => ({ ...x }));
    prefs.baseRadius3d = p.baseR;
  }

  /* ---------- SVG Coordinate Helpers ---------- */
  const px2d = (x: number) => 170 + x * 44;
  const py2d = (y: number) => (prefs.hangView ? 56 : 292) - y * 36;
  // Exact clockwise SVG rotation angle so vector from pivot to CoM hangs vertically downward!
  const hangRotDeg = $derived.by(() => {
    if (!prefs.hangView) return 0;
    const vx = (com2d.xBar - activePivot.x) * 44;
    const vy = -(com2d.yBar - activePivot.y) * 36;
    return rad2deg(Math.atan2(vx, vy));
  });

  const s3x = (x: number) => 340 + x * 36;
  const s3y = (y: number) => 282 - y * 34;
</script>

<main class="layout mc-two" hidden={off} data-app-workspace-manual={manualWorkspace ? '' : undefined}>
  <section class="panel stage" aria-label="Centre of mass visualiser">
    <div class="stage-head">
      <div class="label-chip">
        {prefs.mode === '2d' ? '2D Laminas, Hanging & Toppling' : '3D Composite Solids'}
        <small>{prefs.mode === '2d' ? 'M2' : 'M3'}</small>
      </div>
      <div class="stage-tools">
        <Seg label="CoM dimension" options={[['2d', '2D Laminas (M2)'], ['3d', '3D Solids (M3)']] as const} bind:value={prefs.mode} />
      </div>
    </div>

    <div class="mc-presets" data-lab-presets>
      <small>Presets</small>
      {#if prefs.mode === '2d'}
        {#each Object.entries(PRESETS_2D) as [id, p] (id)}
          <button type="button" class="chip" aria-pressed={prefs.preset2d === id} onclick={() => apply2dPreset(id)}>{p.label}</button>
        {/each}
        <button type="button" class="btn sm mc-hang" aria-pressed={prefs.hangView} data-sim-toggle onclick={() => (prefs.hangView = !prefs.hangView)}>
          {prefs.hangView ? 'Back to grid' : 'Hang from pivot'}
        </button>
      {:else}
        {#each Object.entries(PRESETS_3D) as [id, p] (id)}
          <button type="button" class="chip" aria-pressed={prefs.preset3d === id} onclick={() => apply3dPreset(id)}>{p.label}</button>
        {/each}
      {/if}
    </div>

    <div class="mc-board">
      {#if prefs.mode === '2d'}
        {@const pivX = px2d(activePivot.x)}
        {@const pivY = py2d(activePivot.y)}
        <svg class="mc-svg" viewBox="0 0 680 330" role="img" aria-label="2D lamina centre of mass">
          {#if !prefs.hangView}
            {#each [0, 1, 2, 3, 4, 5, 6, 7] as gx (gx)}
              <line class="grid" x1={px2d(gx)} y1="30" x2={px2d(gx)} y2="296" />
              <text class="tick-t" x={px2d(gx)} y="314" text-anchor="middle">{gx}</text>
            {/each}
            {#each [0, 1, 2, 3, 4, 5, 6] as gy (gy)}
              <line class="grid" x1="150" y1={py2d(gy)} x2="520" y2={py2d(gy)} />
              <text class="tick-t" x="142" y={py2d(gy) + 4} text-anchor="end">{gy}</text>
            {/each}
            <line class="axis" x1="150" y1={py2d(0)} x2="520" y2={py2d(0)} />
            <line class="axis" x1={px2d(0)} y1="30" x2={px2d(0)} y2="296" />
          {:else}
            <!-- Pivot pin and vertical plumb line -->
            <circle cx={pivX} cy={pivY} r="7" fill="var(--good)" />
            <line class="dashed" x1={pivX} y1={pivY} x2={pivX} y2="315" />
            <text class="tick-t" x={pivX + 10} y="308">Vertical through pivot &amp; G</text>
          {/if}

          <g transform={`rotate(${hangRotDeg.toFixed(2)}, ${pivX.toFixed(1)}, ${pivY.toFixed(1)})`}>
            {#each prefs.pieces2d as pc (pc.id)}
              {#if pc.kind === 'rect'}
                <rect
                  x={px2d(pc.x)} y={py2d(pc.y + pc.h)}
                  width={Math.abs(pc.w * 44)} height={Math.abs(pc.h * 36)}
                  fill={pc.sign > 0 ? 'color-mix(in srgb, var(--accent) 24%, var(--surf))' : 'var(--solid)'}
                  stroke={pc.sign > 0 ? 'var(--accent)' : 'var(--redox)'}
                  stroke-dasharray={pc.sign > 0 ? undefined : '5 4'}
                  stroke-width="2"
                />
              {:else}
                <polygon
                  points={`${px2d(pc.x)},${py2d(pc.y)} ${px2d(pc.x + pc.w)},${py2d(pc.y)} ${px2d(pc.x)},${py2d(pc.y + pc.h)}`}
                  fill={pc.sign > 0 ? 'color-mix(in srgb, var(--cond) 24%, var(--surf))' : 'var(--solid)'}
                  stroke="var(--cond)" stroke-width="2"
                />
              {/if}
            {/each}

            {#each com2d.rows as row (row.id)}
              <circle cx={px2d(row.cx)} cy={py2d(row.cy)} r="3.5" fill="var(--muted)" />
            {/each}

            {#if com2d.valid}
              <circle cx={px2d(com2d.xBar)} cy={py2d(com2d.yBar)} r="6.5" fill="var(--redox)" stroke="var(--surf)" stroke-width="2" />
              <text class="flab" x={px2d(com2d.xBar) + 10} y={py2d(com2d.yBar) + 4} fill="var(--redox)">G ({fmt(com2d.xBar, 2)}, {fmt(com2d.yBar, 2)})</text>
            {/if}

            {#if !prefs.hangView}
              <circle cx={pivX} cy={pivY} r="5.5" fill="none" stroke="var(--good)" stroke-width="2.2" />
            {/if}
          </g>
        </svg>
      {:else}
        <!-- 3D Solids Cross-section & Centroids -->
        <svg class="mc-svg" viewBox="0 0 680 320" role="img" aria-label="3D composite solid cross section">
          <line class="dashed" x1="340" y1="18" x2="340" y2="296" />
          <line class="axis" x1="150" y1={s3y(0)} x2="530" y2={s3y(0)} />
          {#each prefs.pieces3d as sp (sp.id)}
            {#if sp.kind === 'cylinder'}
              {@const yTop = Math.max(sp.baseY, sp.baseY + sp.dir * sp.h)}
              <rect
                x={s3x(-sp.r)} y={s3y(yTop)}
                width={sp.r * 2 * 36} height={sp.h * 34}
                fill={sp.sign > 0 ? 'color-mix(in srgb, var(--accent) 22%, var(--surf))' : 'var(--solid)'}
                stroke={sp.sign > 0 ? 'var(--accent)' : 'var(--redox)'}
                stroke-width="2"
              />
            {:else if sp.kind === 'cone' || sp.kind === 'cone_shell'}
              {@const yApex = sp.baseY + sp.dir * sp.h}
              <polygon
                points={`${s3x(-sp.r)},${s3y(sp.baseY)} ${s3x(sp.r)},${s3y(sp.baseY)} ${s3x(0)},${s3y(yApex)}`}
                fill={sp.sign > 0 ? 'color-mix(in srgb, var(--cond) 22%, var(--surf))' : 'var(--solid)'}
                stroke={sp.sign > 0 ? 'var(--cond)' : 'var(--redox)'}
                stroke-dasharray={sp.sign > 0 ? undefined : '5 4'}
                stroke-width="2"
              />
            {:else}
              {@const rx = sp.r * 36}
              {@const ry = sp.r * 34}
              {@const y0 = s3y(sp.baseY)}
              <path
                d={`M${s3x(-sp.r)},${y0} A${rx} ${ry} 0 0 ${sp.dir > 0 ? 1 : 0} ${s3x(sp.r)},${y0} Z`}
                fill="color-mix(in srgb, var(--good) 20%, var(--surf))"
                stroke="var(--good)" stroke-width="2"
              />
            {/if}
          {/each}

          {#each com3d.rows as r (r.id)}
            <circle cx="340" cy={s3y(r.cy)} r="4" fill="var(--muted)" />
            <text class="tick-t" x="352" y={s3y(r.cy) + 4}>{r.id}: y = {fmt(r.cy, 2)} ({r.formula})</text>
          {/each}

          {#if com3d.valid}
            <circle cx="340" cy={s3y(com3d.yBar)} r="7" fill="var(--redox)" stroke="var(--surf)" stroke-width="2" />
            <text class="flab" x="326" y={s3y(com3d.yBar) + 4} text-anchor="end" fill="var(--redox)">Composite ȳ = {fmt(com3d.yBar, 3)}</text>
          {/if}
        </svg>
      {/if}
    </div>

    <div class="mc-card" style="margin-top:12px">
      <h3>Mass–Moment Table</h3>
      <div class="mx-wrap">
        <table class="mx">
          {#if prefs.mode === '2d'}
            <thead><tr><th>Piece</th><th>Area Aᵢ</th><th>xᵢ</th><th>yᵢ</th><th>Aᵢ xᵢ</th><th>Aᵢ yᵢ</th></tr></thead>
            <tbody>
              {#each com2d.rows as r (r.id)}
                <tr><th>{r.id} ({r.label})</th><td>{fmt(r.area, 2)}</td><td>{fmt(r.cx, 2)}</td><td>{fmt(r.cy, 2)}</td><td>{fmt(r.ax, 2)}</td><td>{fmt(r.ay, 2)}</td></tr>
              {/each}
              <tr><th>Total</th><td>{fmt(com2d.totalArea, 2)}</td><td colspan="2">G = ({fmt(com2d.xBar, 3)}, {fmt(com2d.yBar, 3)})</td><td>{fmt(com2d.sumAx, 2)}</td><td>{fmt(com2d.sumAy, 2)}</td></tr>
            </tbody>
          {:else}
            <thead><tr><th>Solid / Shell</th><th>Volume / Area</th><th>yᵢ from datum</th><th>Mᵢ yᵢ</th><th>Booklet rule</th></tr></thead>
            <tbody>
              {#each com3d.rows as r (r.id)}
                <tr><th>{r.id}</th><td>{fmt(r.measure, 2)}</td><td>{fmt(r.cy, 3)}</td><td>{fmt(r.my, 2)}</td><td>{r.formula}</td></tr>
              {/each}
              <tr><th>Composite</th><td>{fmt(com3d.totalMeasure, 2)}</td><td>ȳ = {fmt(com3d.yBar, 3)}</td><td>{fmt(com3d.sumMy, 2)}</td><td>Topple α_max = {fmt(com3d.toppleDeg, 1)}°</td></tr>
            </tbody>
          {/if}
        </table>
      </div>
    </div>
  </section>

  {#if !manualWorkspace}{@render controls()}{/if}
</main>

{#if manualWorkspace}
  <SimControls scope={`mechanics:com:${prefs.mode}`} labClass="mc-two">{@render controls()}</SimControls>
{/if}

{#snippet controls()}
  <aside class="panel side" aria-label="Centre of mass controls">
    <div class="ph"><h2>Geometry &amp; Stability</h2></div>
    <div class="ctls">
      {#if prefs.mode === '2d'}
        <div class="ctl">
          <span class="ctl-l">Suspension pivot P</span>
          <div class="mc-presets" data-lab-presets style="margin:0">
            {#each pivotOpts as pv, idx (pv.label)}
              <button type="button" class="chip" aria-pressed={prefs.pivotIdx === idx} onclick={() => (prefs.pivotIdx = idx as 0 | 1 | 2)}>{pv.label}</button>
            {/each}
          </div>
        </div>
        <div class="eq">
          When freely suspended from {activePivot.label}, PG is vertical, making angle {fmt(Math.abs(com2d.hangTiltDeg), 2)}° with the vertical edge.
        </div>

        <label class="ctl">
          <span class="ctl-l">Test toppling on slope <b>{prefs.slopeDeg}°</b> (base [0, {fmtTrim(baseWidth2d, 1)}])</span>
          <input class="slider" type="range" min="0" max="65" step="1" bind:value={prefs.slopeDeg} />
        </label>
        <div class="mc-verdict {tips2d ? 'bad' : 'ok'}" style="margin-top:0">
          <span class="mc-pill {tips2d ? 'bad' : 'ok'}">{tips2d ? 'Topples!' : 'Does not topple'}</span>
          <span>Critical angle α = tan⁻¹(x̄/ȳ) = {fmt(topple2dDeg, 2)}°.</span>
        </div>
      {:else}
        <label class="ctl">
          <span class="ctl-l">Base contact radius (for toppling) <b>{fmtTrim(prefs.baseRadius3d, 2)}</b></span>
          <input class="slider" type="range" min="0.5" max="3.5" step="0.1" bind:value={prefs.baseRadius3d} />
        </label>
        <p class="why">
          Key M3 centroids measured from the base / plane face: solid cone <b>¼h</b>, conical shell <b>⅓h</b>, solid hemisphere <b>⅜r</b>, hemispherical shell <b>½r</b>. Subtract voids with negative volume/area!
        </p>
      {/if}
    </div>

    <TopicLinks items={[
      { id: 'M2.2.1', label: 'Discrete CoM' },
      { id: 'M2.2.2', label: 'Laminas CoM' },
      { id: 'M2.2.3', label: 'Equilibrium' },
      { id: 'M3.5.1', label: '3D rigid bodies' },
      { id: 'M3.5.2', label: 'Toppling (M3)' },
    ]} />
  </aside>
{/snippet}
