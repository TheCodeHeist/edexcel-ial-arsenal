<script lang="ts" module>
  import type { BeamLoad } from './physics';

  export interface MomentPrefs {
    view: 'beam' | 'ladder';
    beamLength: number;
    beamMass: number;
    comPos: number;
    supportA: number;
    supportB: number;
    loads: BeamLoad[];
    ladderLen: number;
    ladderMass: number;
    ladderComFrac: number;
    ladderAngle: number;
    muGround: number;
    muWall: number;
    personMass: number;
    personFrac: number;
  }

  export const MOMENT_PREFS: MomentPrefs = {
    view: 'beam',
    beamLength: 8,
    beamMass: 20,
    comPos: 4,
    supportA: 1.5,
    supportB: 6,
    loads: [{ x: 3, mass: 15 }, { x: 7.5, mass: 25 }],
    ladderLen: 5,
    ladderMass: 16,
    ladderComFrac: 0.5,
    ladderAngle: 55,
    muGround: 0.45,
    muWall: 0,
    personMass: 60,
    personFrac: 0.65,
  };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { SimControls } from '../../components/ui/drawer';
  import { watchNextPhone } from '../../lib/watchNextPhone';
  import Seg from '../../components/ui/Seg.svelte';
  import TopicLinks from './TopicLinks.svelte';
  import { fmt, fmtTrim, G, solveBeam, solveLadder } from './physics';

  let { prefs, hidden: off = false, stats = $bindable([]) }: {
    prefs: MomentPrefs;
    hidden?: boolean;
    stats?: [string, string | number][];
  } = $props();

  let nextPhone = $state(false);
  const manualWorkspace = $derived(nextPhone && !off);
  onMount(() => watchNextPhone((active) => { nextPhone = active; }));

  const beam = $derived.by(() =>
    solveBeam({
      length: prefs.beamLength,
      beamMass: prefs.beamMass,
      comPos: prefs.comPos,
      supportA: prefs.supportA,
      supportB: prefs.supportB,
      loads: prefs.loads,
    }),
  );

  const ladder = $derived.by(() =>
    solveLadder({
      length: prefs.ladderLen,
      ladderMass: prefs.ladderMass,
      comFrac: prefs.ladderComFrac,
      angleDeg: prefs.ladderAngle,
      muGround: prefs.muGround,
      muWall: prefs.muWall,
      personMass: prefs.personMass,
      personFrac: prefs.personFrac,
    }),
  );

  $effect(() => {
    if (prefs.view === 'beam') {
      stats = [
        ['R_A', `${fmt(beam.RA, 1)} N`],
        ['R_B', `${fmt(beam.RB, 1)} N`],
        ['Total W', `${fmt(beam.totalWeight, 1)} N`],
        ['State', beam.status === 'balanced' ? 'Balanced' : beam.status === 'limiting' ? 'Limiting' : 'Tilting!'],
      ];
    } else {
      stats = [
        ['R_ground', `${fmt(ladder.Rg, 1)} N`],
        ['R_wall', `${fmt(ladder.Rw, 1)} N`],
        ['μ_min ground', fmt(ladder.muMinGround, 3)],
        ['State', ladder.slips ? 'Slips!' : 'Safe'],
      ];
    }
  });

  function updateLoad(idx: number, field: 'x' | 'mass', val: number) {
    const next = prefs.loads.map((l) => ({ ...l }));
    next[idx][field] = val;
    prefs.loads = next;
  }

  /* ---------- SVG Geometries ---------- */
  const bxScale = (x: number) => 60 + (x / Math.max(1, beam.L)) * 560;

  const ladSvg = $derived.by(() => {
    const bx = 210;
    const by = 278;
    const Lpx = 215;
    const topX = bx + Lpx * Math.cos(ladder.theta);
    const topY = by - Lpx * Math.sin(ladder.theta);
    const px = bx + ladder.pf * (topX - bx);
    const py = by + ladder.pf * (topY - by);
    const cx = bx + ladder.c * (topX - bx);
    const cy = by + ladder.c * (topY - by);
    return { bx, by, topX, topY, px, py, cx, cy };
  });
</script>

<main class="layout mc-two" hidden={off} data-app-workspace-manual={manualWorkspace ? '' : undefined}>
  <section class="panel stage" aria-label="Moments and rigid body equilibrium">
    <div class="stage-head">
      <div class="label-chip">
        {prefs.view === 'beam' ? 'Non-Uniform Beam & Tilting' : 'Ladder Equilibrium (Rigid Body)'}
        <small>{prefs.view === 'beam' ? 'M1' : 'M2'}</small>
      </div>
      <div class="stage-tools">
        <Seg label="Moments mode" options={[['beam', 'Beam (M1)'], ['ladder', 'Ladder (M2)']] as const} bind:value={prefs.view} />
      </div>
    </div>

    <div class="mc-board">
      {#if prefs.view === 'beam'}
        <svg class="mc-svg" viewBox="0 0 680 280" role="img" aria-label="Beam with supports and point loads">
          <defs>
            <marker id="mc-m-up" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--good)" /></marker>
            <marker id="mc-m-dn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--redox)" /></marker>
          </defs>

          <!-- Ruler axis -->
          <line class="axis" x1="60" y1="240" x2="620" y2="240" />
          {#each [0, 0.25, 0.5, 0.75, 1] as f (f)}
            {@const tx = f * beam.L}
            <text class="tick-t" x={bxScale(tx)} y="258" text-anchor="middle">{fmtTrim(tx, 1)} m</text>
          {/each}

          <!-- Beam bar -->
          <rect x="60" y="128" width="560" height="16" rx="4" fill="color-mix(in srgb, var(--ink) 18%, var(--surf))" stroke="var(--ink)" stroke-width="2" />

          <!-- Supports A and B -->
          {#each [['A', beam.xA, beam.RA], ['B', beam.xB, beam.RB]] as [lbl, sx, rv] (lbl)}
            {@const px = bxScale(sx as number)}
            <polygon points={`${px},144 ${px - 12},172 ${px + 12},172`} fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2" />
            <text class="tick-t" x={px} y="186" text-anchor="middle">{lbl} ({fmtTrim(sx as number, 1)}m)</text>
            {#if (rv as number) > 0.01}
              {@const hArr = Math.min(72, Math.max(22, ((rv as number) / Math.max(10, beam.totalWeight)) * 105))}
              <line x1={px} y1="126" x2={px} y2={126 - hArr} stroke="var(--good)" stroke-width="2.6" marker-end="url(#mc-m-up)" />
              <text class="flab" x={px} y={120 - hArr} text-anchor="middle" fill="var(--good)">R_{lbl} = {fmt(rv as number, 1)} N</text>
            {/if}
          {/each}

          <!-- Beam Weight at CoM -->
          <circle cx={bxScale(beam.xG)} cy="136" r="4" fill="var(--amph)" />
          <line x1={bxScale(beam.xG)} y1="144" x2={bxScale(beam.xG)} y2="202" stroke="var(--redox)" stroke-width="2.4" marker-end="url(#mc-m-dn)" />
          <text class="flab" x={bxScale(beam.xG)} y="218" text-anchor="middle" fill="var(--redox)">Beam {beam.M}g = {fmt(beam.M * G, 1)} N</text>

          <!-- Extra loads -->
          {#each prefs.loads as ld, idx (idx)}
            {@const lx = bxScale(Math.max(0, Math.min(beam.L, ld.x)))}
            <rect class="block" x={lx - 13} y="106" width="26" height="22" rx="3" />
            <text x={lx} y="121" text-anchor="middle" font-family="var(--f-mono)" font-weight="700" font-size="10.5" fill="var(--ink)">{ld.mass}kg</text>
            <line x1={lx} y1="144" x2={lx} y2="188" stroke="var(--redox)" stroke-width="2.2" marker-end="url(#mc-m-dn)" />
          {/each}
        </svg>
      {:else}
        <svg class="mc-svg" viewBox="0 0 680 320" role="img" aria-label="Ladder resting against wall">
          <defs>
            <marker id="mc-l-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--good)" /></marker>
            <marker id="mc-l-f" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--amph)" /></marker>
            <marker id="mc-l-w" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="var(--redox)" /></marker>
          </defs>

          <!-- Floor & wall -->
          <rect class="surface" x={ladSvg.topX} y="30" width="28" height="252" />
          <line class="axis" x1="120" y1={ladSvg.by} x2={ladSvg.topX + 40} y2={ladSvg.by} />

          <!-- Ladder rod -->
          <line x1={ladSvg.bx} y1={ladSvg.by} x2={ladSvg.topX} y2={ladSvg.topY} stroke="var(--ink)" stroke-width="6" stroke-linecap="round" />
          <line x1={ladSvg.bx} y1={ladSvg.by} x2={ladSvg.topX} y2={ladSvg.topY} stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" />

          <!-- Ladder CoM weight -->
          <circle cx={ladSvg.cx} cy={ladSvg.cy} r="4.5" fill="var(--redox)" />
          <line x1={ladSvg.cx} y1={ladSvg.cy} x2={ladSvg.cx} y2={ladSvg.cy + 46} stroke="var(--redox)" stroke-width="2.2" marker-end="url(#mc-l-w)" />
          <text class="flab" x={ladSvg.cx - 8} y={ladSvg.cy + 58} text-anchor="end" fill="var(--redox)">{ladder.M}g</text>

          <!-- Climber weight -->
          {#if ladder.mp > 0}
            <circle cx={ladSvg.px} cy={ladSvg.py} r="6.5" fill="var(--cond)" stroke="var(--surf)" stroke-width="2" />
            <line x1={ladSvg.px} y1={ladSvg.py} x2={ladSvg.px} y2={ladSvg.py + 52} stroke="var(--redox)" stroke-width="2.4" marker-end="url(#mc-l-w)" />
            <text class="flab" x={ladSvg.px + 8} y={ladSvg.py + 46} fill="var(--redox)">{ladder.mp}g</text>
          {/if}

          <!-- Ground forces -->
          <line x1={ladSvg.bx} y1={ladSvg.by} x2={ladSvg.bx} y2={ladSvg.by - 58} stroke="var(--good)" stroke-width="2.6" marker-end="url(#mc-l-r)" />
          <text class="flab" x={ladSvg.bx - 8} y={ladSvg.by - 62} text-anchor="end" fill="var(--good)">R_g = {fmt(ladder.Rg, 1)} N</text>
          <line x1={ladSvg.bx} y1={ladSvg.by} x2={ladSvg.bx + 58} y2={ladSvg.by} stroke="var(--amph)" stroke-width="2.6" marker-end="url(#mc-l-f)" />
          <text class="flab" x={ladSvg.bx + 62} y={ladSvg.by + 16} fill="var(--amph)">F_g = {fmt(ladder.FgNeeded, 1)} N</text>

          <!-- Wall reaction & friction -->
          <line x1={ladSvg.topX} y1={ladSvg.topY} x2={ladSvg.topX - 58} y2={ladSvg.topY} stroke="var(--good)" stroke-width="2.6" marker-end="url(#mc-l-r)" />
          <text class="flab" x={ladSvg.topX - 64} y={ladSvg.topY + 4} text-anchor="end" fill="var(--good)">R_w = {fmt(ladder.Rw, 1)} N</text>
          {#if ladder.muW > 0}
            <line x1={ladSvg.topX} y1={ladSvg.topY} x2={ladSvg.topX} y2={ladSvg.topY - 40} stroke="var(--amph)" stroke-width="2.4" marker-end="url(#mc-l-f)" />
            <text class="flab" x={ladSvg.topX - 8} y={ladSvg.topY - 44} text-anchor="end" fill="var(--amph)">F_w = {fmt(ladder.Fw, 1)} N</text>
          {/if}

          <text class="tick-t" x={ladSvg.bx + 42} y={ladSvg.by - 12}>{ladder.thetaDeg}°</text>
        </svg>
      {/if}
    </div>

    <div class="mc-card" style="margin-top:12px">
      <h3>Equilibrium Equations (g = {G})</h3>
      {#if prefs.view === 'beam'}
        <ul class="mc-work">
          <li><b>M(A)</b><span>R_B × {fmtTrim(beam.xB - beam.xA, 2)} = {fmt(beam.momentAboutA, 1)} N·m → R_B = {fmt(beam.rawRB, 2)} N</span></li>
          <li><b>↑ Forces</b><span>R_A + R_B = {fmt(beam.totalWeight, 1)} N → R_A = {fmt(beam.rawRA, 2)} N</span></li>
          {#if beam.maxEndMassRight !== null}
            <li><b>Max tip</b><span>Max mass at right end ({beam.L} m) before tilting about B: {fmt(beam.maxEndMassRight, 2)} kg</span></li>
          {/if}
        </ul>
        <div class="mc-verdict {beam.status === 'balanced' ? 'ok' : beam.status === 'limiting' ? 'warn' : 'bad'}">
          <span class="mc-pill {beam.status === 'balanced' ? 'ok' : beam.status === 'limiting' ? 'warn' : 'bad'}">
            {beam.status === 'balanced' ? 'Stable' : beam.status === 'limiting' ? 'On point of tilting' : beam.status === 'tilt_right' ? 'Tilts over B (R_A < 0)' : 'Tilts over A (R_B < 0)'}
          </span>
          <span>A beam cannot pull downward on a simple pivot: negative raw reaction signals tilting!</span>
        </div>
      {:else}
        <ul class="mc-work">
          <li><b>M(base)</b><span>Wall torque {ladder.L}(R_w sin {ladder.thetaDeg}° {ladder.muW > 0 ? `+ μ_w R_w cos ${ladder.thetaDeg}°` : ''}) = weight torque → R_w = {fmt(ladder.Rw, 2)} N</span></li>
          <li><b>→ / ↑</b><span>F_g = R_w = {fmt(ladder.FgNeeded, 2)} N · R_g = {ladder.M + ladder.mp}g − F_w = {fmt(ladder.Rg, 2)} N</span></li>
          <li><b>Max F_g</b><span>F_max = μ_g R_g = {fmtTrim(ladder.muG, 2)} × {fmt(ladder.Rg, 2)} = {fmt(ladder.fGroundMax, 2)} N (need μ ≥ {fmt(ladder.muMinGround, 3)})</span></li>
          {#if ladder.maxClimbFrac !== null}
            <li><b>Climb</b><span>Max safe distance along ladder: {fmt(Math.max(0, Math.min(ladder.L, ladder.maxClimbFrac * ladder.L)), 2)} m ({fmt(ladder.maxClimbFrac * 100, 1)}% of {ladder.L} m)</span></li>
          {/if}
        </ul>
        <div class="mc-verdict {ladder.slips ? 'bad' : 'ok'}">
          <span class="mc-pill {ladder.slips ? 'bad' : 'ok'}">{ladder.slips ? 'Ladder slips!' : 'In equilibrium'}</span>
          <span>{ladder.slips ? `Required F_g (${fmt(ladder.FgNeeded, 1)} N) exceeds μ_g R_g (${fmt(ladder.fGroundMax, 1)} N).` : `Required F_g (${fmt(ladder.FgNeeded, 1)} N) ≤ μ_g R_g (${fmt(ladder.fGroundMax, 1)} N).`}</span>
        </div>
      {/if}
    </div>
  </section>

  {#if !manualWorkspace}{@render controls()}{/if}
</main>

{#if manualWorkspace}
  <SimControls scope={`mechanics:moments:${prefs.view}`} labClass="mc-two">{@render controls()}</SimControls>
{/if}

{#snippet controls()}
  <aside class="panel side" aria-label="Moments controls">
    <div class="ph"><h2>Setup</h2></div>
    <div class="ctls">
      {#if prefs.view === 'beam'}
        <div class="row2">
          <label class="ctl"><span class="ctl-l">Length L (m)</span><input class="inp" type="number" min="4" max="16" step="0.5" bind:value={prefs.beamLength} /></label>
          <label class="ctl"><span class="ctl-l">Beam mass (kg)</span><input class="inp" type="number" min="2" max="100" step="1" bind:value={prefs.beamMass} /></label>
        </div>
        <label class="ctl">
          <span class="ctl-l">Beam CoM position <b>{fmtTrim(prefs.comPos, 2)} m</b></span>
          <input class="slider" type="range" min="0.5" max={prefs.beamLength - 0.5} step="0.25" bind:value={prefs.comPos} />
        </label>
        <div class="row2">
          <label class="ctl"><span class="ctl-l">Support A (m)</span><input class="inp" type="number" min="0" max={prefs.beamLength - 1} step="0.5" bind:value={prefs.supportA} /></label>
          <label class="ctl"><span class="ctl-l">Support B (m)</span><input class="inp" type="number" min="1" max={prefs.beamLength} step="0.5" bind:value={prefs.supportB} /></label>
        </div>

        <div class="mc-card" style="margin:4px 0 0">
          <h3>Point Loads</h3>
          {#each prefs.loads as ld, idx (idx)}
            <div class="row2" style="margin-bottom:6px">
              <label class="ctl"><span class="ctl-l">Load {idx + 1} x (m)</span><input class="inp" type="number" min="0" max={prefs.beamLength} step="0.5" value={ld.x} oninput={(e) => updateLoad(idx, 'x', Number((e.currentTarget as HTMLInputElement).value))} /></label>
              <label class="ctl"><span class="ctl-l">Mass (kg)</span><input class="inp" type="number" min="0" step="1" value={ld.mass} oninput={(e) => updateLoad(idx, 'mass', Number((e.currentTarget as HTMLInputElement).value))} /></label>
            </div>
          {/each}
        </div>
      {:else}
        <label class="ctl">
          <span class="ctl-l">Angle to ground θ <b>{prefs.ladderAngle}°</b></span>
          <input class="slider" type="range" min="25" max="78" step="1" bind:value={prefs.ladderAngle} />
        </label>
        <label class="ctl">
          <span class="ctl-l">Ground friction μ_g <b>{fmtTrim(prefs.muGround, 2)}</b></span>
          <input class="slider" type="range" min="0.1" max="1" step="0.02" bind:value={prefs.muGround} />
        </label>
        <label class="ctl">
          <span class="ctl-l">Wall friction μ_w (0 = smooth) <b>{fmtTrim(prefs.muWall, 2)}</b></span>
          <input class="slider" type="range" min="0" max="0.6" step="0.02" bind:value={prefs.muWall} />
        </label>
        <label class="ctl">
          <span class="ctl-l">Climber position ({fmt(prefs.personFrac * prefs.ladderLen, 2)} m)</span>
          <input class="slider" type="range" min="0" max="1" step="0.05" bind:value={prefs.personFrac} />
        </label>
        <div class="row2">
          <label class="ctl"><span class="ctl-l">Ladder mass (kg)</span><input class="inp" type="number" min="2" step="1" bind:value={prefs.ladderMass} /></label>
          <label class="ctl"><span class="ctl-l">Climber mass (kg)</span><input class="inp" type="number" min="0" step="5" bind:value={prefs.personMass} /></label>
        </div>
      {/if}
    </div>

    <TopicLinks items={[
      { id: 'M1.6.1', label: 'Moments (M1)' },
      { id: 'M2.5.1', label: 'Moments on bodies' },
      { id: 'M2.5.2', label: 'Ladder equilibrium' },
    ]} />
  </aside>
{/snippet}
