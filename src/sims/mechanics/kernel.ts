/* Kernel live tools & plain-text state formatters for Mechanics Lab (Edexcel IAL M1–M3, WME01–WME03). */

import { provideKernelTools } from '../../lib/kernel/live';
import {
  fmt, fmtTrim, G, solveInclined, solvePulley, solveBeam, solveLadder,
  solveCollision1D, solveImpulse2D, solveLaminaCoM, solveSolid3DCoM,
  solveVerticalCircle, solveConicalPendulum, solveBankedTrack, solveElasticShm,
} from './physics';
import type { InclinedPrefs } from './InclinedPlane.svelte';
import type { PulleyPrefs } from './Pulleys.svelte';
import type { MomentPrefs } from './Moments.svelte';
import type { CollisionPrefs } from './Collisions.svelte';
import type { ComPrefs } from './CentreOfMass.svelte';
import type { CirclePrefs } from './CircularMotion.svelte';
import type { ElasticPrefs } from './ElasticShm.svelte';
import { TOPICS, type Topic } from './practice';

export type MechanicsMode = 'inclined' | 'pulleys' | 'moments' | 'collisions' | 'com' | 'circle' | 'elastic' | 'practice';

export function matchMechanicsMode(s: string): MechanicsMode {
  const q = s.trim().toLowerCase().replace(/^#/, '');
  const map: Record<string, MechanicsMode> = {
    inclined: 'inclined', slope: 'inclined', slopes: 'inclined', friction: 'inclined', work: 'inclined', energy: 'inclined',
    pulleys: 'pulleys', pulley: 'pulleys', connected: 'pulleys', atwood: 'pulleys',
    moments: 'moments', moment: 'moments', beam: 'moments', ladder: 'moments', tilting: 'moments',
    collisions: 'collisions', collision: 'collisions', impulse: 'collisions', restitution: 'collisions', momentum: 'collisions',
    com: 'com', centre: 'com', center: 'com', lamina: 'com', solids: 'com', toppling: 'com',
    circle: 'circle', circular: 'circle', vertical: 'circle', conical: 'circle', banked: 'circle',
    elastic: 'elastic', shm: 'elastic', spring: 'elastic', string: 'elastic', hooke: 'elastic',
    practice: 'practice', quiz: 'practice',
  };
  if (map[q]) return map[q];
  throw new Error(`Unknown Mechanics Lab tab "${s}". Use: inclined, pulleys, moments, collisions, com, circle, elastic, or practice.`);
}

export function formatInclined(p: InclinedPrefs): string {
  const s = solveInclined(p);
  return `Inclined plane m=${p.mass} kg, θ=${p.angleDeg}°, μ=${p.mu}, P=${p.pullForce} N (${p.pullRelativeTo} ${p.pullAngleDeg}°), u=${p.initialSpeed} m s⁻¹, d=${p.distance} m (g=${G}): R=${fmt(s.R, 2)} N, F_max=${fmt(s.fMax, 2)} N, status=${s.status}, F=${fmt(s.frictionMag, 2)} N, a_up=${fmt(s.aUp, 3)} m s⁻², v_end=${fmt(s.vEnd, 2)} m s⁻¹, ΔKE=${fmt(s.deltaKE, 1)} J, ΔGPE=${fmt(s.deltaGPE, 1)} J, W_F=${fmt(s.wdFriction, 1)} J.`;
}

export function formatPulley(p: PulleyPrefs): string {
  const s = solvePulley(p);
  return `Pulley (${p.setup}): m₁=${p.m1} kg, m₂=${p.m2} kg, μ=${p.mu}, θ=${p.angleDeg}°, h=${p.dropHeight} m: ${s.motion}, a=${fmt(s.a, 3)} m s⁻², T=${fmt(s.T, 2)} N, force on pulley=${fmt(s.pulleyForce, 2)} N, v_impact=${fmt(s.vImpact, 2)} m s⁻¹.`;
}

export function formatMoments(p: MomentPrefs): string {
  if (p.view === 'beam') {
    const b = solveBeam({ length: p.beamLength, beamMass: p.beamMass, comPos: p.comPos, supportA: p.supportA, supportB: p.supportB, loads: p.loads });
    return `Beam L=${b.L} m, M=${b.M} kg (CoM ${b.xG} m), supports A=${b.xA} m, B=${b.xB} m: R_A=${fmt(b.RA, 2)} N, R_B=${fmt(b.RB, 2)} N, status=${b.status}.`;
  }
  const l = solveLadder({ length: p.ladderLen, ladderMass: p.ladderMass, comFrac: p.ladderComFrac, angleDeg: p.ladderAngle, muGround: p.muGround, muWall: p.muWall, personMass: p.personMass, personFrac: p.personFrac });
  return `Ladder L=${l.L} m, M=${l.M} kg, θ=${l.thetaDeg}°, μ_g=${l.muG}, μ_w=${l.muW}, climber=${l.mp} kg at ${(l.pf * 100).toFixed(0)}%: R_w=${fmt(l.Rw, 2)} N, R_g=${fmt(l.Rg, 2)} N, F_g=${fmt(l.FgNeeded, 2)} N (max ${fmt(l.fGroundMax, 2)} N), μ_min=${fmt(l.muMinGround, 3)}, slips=${l.slips}.`;
}

export function formatCollision(p: CollisionPrefs): string {
  if (p.mode === '1d') {
    const c = solveCollision1D(p);
    return `1D collision m_A=${p.mA}, m_B=${p.mB}, u_A=${p.uA}, u_B=${p.uB}, e=${p.e}: v_A=${fmt(c.vA1, 3)}, v_B=${fmt(c.vB1, 3)} m s⁻¹, I_B=${fmt(c.impulse1OnB, 2)} N s, KE loss=${fmt(c.keLoss1, 2)} J${c.hitsWall ? `, wall rebound v_B'=${fmt(c.vBWall, 3)}, 2nd collision=${c.secondCollision}` : ''}.`;
  }
  const c = solveImpulse2D(p.mass2d, p.ux, p.uy, p.vx, p.vy);
  return `2D Impulse m=${c.mass} kg, u=(${p.ux},${p.uy}), v=(${p.vx},${p.vy}): I=(${fmt(c.ix, 2)}, ${fmt(c.iy, 2)}) N s, |I|=${fmt(c.iMag, 3)} N s at ${fmt(c.angleDeg, 1)}°, deflection=${fmt(c.deflectionDeg, 1)}°.`;
}

export function formatCom(p: ComPrefs): string {
  if (p.mode === '2d') {
    const c = solveLaminaCoM(p.pieces2d, { x: 0, y: 0 });
    return `2D Lamina (${p.preset2d}): total area=${fmtTrim(c.totalArea, 2)}, CoM=(${fmt(c.xBar, 3)}, ${fmt(c.yBar, 3)}), hang tilt=${fmt(Math.abs(c.hangTiltDeg), 2)}°.`;
  }
  const c = solveSolid3DCoM(p.pieces3d, p.baseRadius3d);
  return `3D Composite (${p.preset3d}): total measure=${fmt(c.totalMeasure, 2)}, ȳ=${fmt(c.yBar, 3)}, topple α_max=${fmt(c.toppleDeg, 2)}°.`;
}

export function formatCircle(p: CirclePrefs): string {
  if (p.mode === 'vertical') {
    const v = solveVerticalCircle(p.mass, p.radius, p.uBottom, p.support, p.thetaDeg);
    return `Vertical circle (${p.support}) r=${v.rad} m, u=${v.u} m s⁻¹, θ=${fmt(v.thetaUsedDeg, 1)}°: outcome=${v.outcome}, v(θ)=${fmt(v.speed, 2)} m s⁻¹, T=${fmt(v.tensionSigned, 2)} N (u_full=${fmt(v.uFull, 2)} m s⁻¹).`;
  }
  if (p.mode === 'conical') {
    const c = solveConicalPendulum(p.mass, p.cLength, p.cOmega);
    return `Conical pendulum l=${c.len} m, ω=${c.omega} rad s⁻¹: θ=${fmt(c.thetaDeg, 2)}°, r=${fmt(c.radius, 3)} m, T=${fmt(c.tension, 2)} N, ω_min=${fmt(c.wMin, 2)} rad s⁻¹.`;
  }
  const b = solveBankedTrack(1200, p.bRadius, p.bAngle, p.bSpeed, p.bMu);
  return `Banked track r=${b.rad} m, θ=${b.deg}°, v=${b.v} m s⁻¹, μ=${b.mu}: v_opt=${fmt(b.vOpt, 2)} m s⁻¹, safe=[${fmt(b.vMin, 2)}, ${Number.isFinite(b.vMax) ? fmt(b.vMax, 2) : '∞'}], status=${b.status}.`;
}

export function formatElastic(p: ElasticPrefs): string {
  const s = solveElasticShm(p);
  return `Elastic ${p.kind} m=${s.m} kg, l=${s.l} m, λ=${s.lam} N, x₀=${s.x0} m: k=${fmt(s.k, 2)} N m⁻¹, eqm e=${fmt(s.eqExt, 4)} m, A=${fmt(s.amplitude, 3)} m, ω=${fmt(s.omega, 3)} rad s⁻¹, T=${fmt(s.totalPeriod, 3)} s, goesSlack=${s.goesSlack}.`;
}

export interface MechanicsKernelHost {
  getState: () => string;
  openTab: (m: MechanicsMode, topic?: Topic | 'all') => Promise<void>;
  inclined: InclinedPrefs;
  pulley: PulleyPrefs;
  moment: MomentPrefs;
  collision: CollisionPrefs;
  com: ComPrefs;
  circle: CirclePrefs;
  elastic: ElasticPrefs;
}

const KERNEL_ABOUT =
  'Mechanics Lab (Edexcel IAL Mathematics M1–M3: WME01, WME02, WME03, using g = 9.8 m s^-2) is open: Inclined planes & friction/work-energy, Pulleys & connected particles, Beam & Ladder moments, 1D/2D collisions & restitution, 2D laminas & 3D composite centres of mass, Vertical/Conical/Banked circular motion, Elastic strings/springs & SHM, and Practice. Use mechanics_ tools to load the student’s numbers on screen and read worked solutions.';

export function provideMechanicsTools(host: MechanicsKernelHost): () => void {
  return provideKernelTools('mechanics', KERNEL_ABOUT, [
    {
      name: 'mechanics_state',
      description: 'Read what is currently shown in Mechanics Lab and its computed Edexcel working.',
      parameters: { type: 'object', properties: {} },
      run: () => host.getState() + '\nTabs: inclined, pulleys, moments, collisions, com, circle, elastic, practice.',
    },
    {
      name: 'mechanics_mode',
      description: 'Switch Mechanics Lab to any tab (inclined, pulleys, moments, collisions, com, circle, elastic, practice).',
      parameters: {
        type: 'object',
        properties: {
          tab: { type: 'string' },
          topic: { type: 'string', description: 'Optional practice topic: all, slopes, pulleys, moments, collisions, energy_com, circle, elastic_shm.' },
        },
        required: ['tab'],
      },
      run: async (a) => {
        const m = matchMechanicsMode(String(a.tab ?? ''));
        let tp: Topic | 'all' | undefined;
        if (m === 'practice' && a.topic !== undefined) {
          const valid = TOPICS.map((x) => x[0]) as string[];
          const raw = String(a.topic).toLowerCase();
          if (!valid.includes(raw)) throw new Error(`topic must be one of: ${valid.join(', ')}.`);
          tp = raw as Topic | 'all';
        }
        await host.openTab(m, tp);
        return host.getState();
      },
    },
    {
      name: 'mechanics_inclined',
      description: 'Configure an inclined plane / friction / work-energy problem and solve R, F, acceleration and ΔKE/ΔGPE.',
      parameters: {
        type: 'object',
        properties: {
          mass: { type: 'number' },
          angleDeg: { type: 'number' },
          mu: { type: 'number' },
          pullForce: { type: 'number' },
          pullAngleDeg: { type: 'number' },
          pullRelativeTo: { type: 'string', enum: ['slope', 'horizontal'] },
          distance: { type: 'number' },
          initialSpeed: { type: 'number' },
        },
      },
      run: async (a) => {
        if (a.mass !== undefined) host.inclined.mass = Number(a.mass);
        if (a.angleDeg !== undefined) host.inclined.angleDeg = Number(a.angleDeg);
        if (a.mu !== undefined) host.inclined.mu = Number(a.mu);
        if (a.pullForce !== undefined) host.inclined.pullForce = Number(a.pullForce);
        if (a.pullAngleDeg !== undefined) host.inclined.pullAngleDeg = Number(a.pullAngleDeg);
        if (a.pullRelativeTo === 'slope' || a.pullRelativeTo === 'horizontal') host.inclined.pullRelativeTo = a.pullRelativeTo;
        if (a.distance !== undefined) host.inclined.distance = Number(a.distance);
        if (a.initialSpeed !== undefined) host.inclined.initialSpeed = Number(a.initialSpeed);
        await host.openTab('inclined');
        return formatInclined(host.inclined);
      },
    },
    {
      name: 'mechanics_pulley',
      description: 'Configure an Atwood, rough table, or rough slope connected-particle pulley system.',
      parameters: {
        type: 'object',
        properties: {
          setup: { type: 'string', enum: ['atwood', 'table', 'slope'] },
          m1: { type: 'number' },
          m2: { type: 'number' },
          mu: { type: 'number' },
          angleDeg: { type: 'number' },
          dropHeight: { type: 'number' },
        },
      },
      run: async (a) => {
        if (a.setup === 'atwood' || a.setup === 'table' || a.setup === 'slope') host.pulley.setup = a.setup;
        if (a.m1 !== undefined) host.pulley.m1 = Number(a.m1);
        if (a.m2 !== undefined) host.pulley.m2 = Number(a.m2);
        if (a.mu !== undefined) host.pulley.mu = Number(a.mu);
        if (a.angleDeg !== undefined) host.pulley.angleDeg = Number(a.angleDeg);
        if (a.dropHeight !== undefined) host.pulley.dropHeight = Number(a.dropHeight);
        await host.openTab('pulleys');
        return formatPulley(host.pulley);
      },
    },
    {
      name: 'mechanics_moments',
      description: 'Configure a beam on supports (M1) or ladder resting against a wall (M2).',
      parameters: {
        type: 'object',
        properties: {
          view: { type: 'string', enum: ['beam', 'ladder'] },
          beamLength: { type: 'number' },
          beamMass: { type: 'number' },
          comPos: { type: 'number' },
          supportA: { type: 'number' },
          supportB: { type: 'number' },
          ladderAngle: { type: 'number' },
          muGround: { type: 'number' },
          muWall: { type: 'number' },
          ladderMass: { type: 'number' },
          personMass: { type: 'number' },
          personFrac: { type: 'number' },
        },
      },
      run: async (a) => {
        if (a.view === 'beam' || a.view === 'ladder') host.moment.view = a.view;
        if (a.beamLength !== undefined) host.moment.beamLength = Number(a.beamLength);
        if (a.beamMass !== undefined) host.moment.beamMass = Number(a.beamMass);
        if (a.comPos !== undefined) host.moment.comPos = Number(a.comPos);
        if (a.supportA !== undefined) host.moment.supportA = Number(a.supportA);
        if (a.supportB !== undefined) host.moment.supportB = Number(a.supportB);
        if (a.ladderAngle !== undefined) host.moment.ladderAngle = Number(a.ladderAngle);
        if (a.muGround !== undefined) host.moment.muGround = Number(a.muGround);
        if (a.muWall !== undefined) host.moment.muWall = Number(a.muWall);
        if (a.ladderMass !== undefined) host.moment.ladderMass = Number(a.ladderMass);
        if (a.personMass !== undefined) host.moment.personMass = Number(a.personMass);
        if (a.personFrac !== undefined) host.moment.personFrac = Number(a.personFrac);
        await host.openTab('moments');
        return formatMoments(host.moment);
      },
    },
    {
      name: 'mechanics_collision',
      description: 'Configure a 1D direct impact (+ optional wall bounce) or 2D vector impulse problem.',
      parameters: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['1d', '2d'] },
          mA: { type: 'number' },
          mB: { type: 'number' },
          uA: { type: 'number' },
          uB: { type: 'number' },
          e: { type: 'number' },
          hasWall: { type: 'boolean' },
          eWall: { type: 'number' },
          mass2d: { type: 'number' },
          ux: { type: 'number' },
          uy: { type: 'number' },
          vx: { type: 'number' },
          vy: { type: 'number' },
        },
      },
      run: async (a) => {
        if (a.mode === '1d' || a.mode === '2d') host.collision.mode = a.mode;
        if (a.mA !== undefined) host.collision.mA = Number(a.mA);
        if (a.mB !== undefined) host.collision.mB = Number(a.mB);
        if (a.uA !== undefined) host.collision.uA = Number(a.uA);
        if (a.uB !== undefined) host.collision.uB = Number(a.uB);
        if (a.e !== undefined) host.collision.e = Number(a.e);
        if (a.hasWall !== undefined) host.collision.hasWall = Boolean(a.hasWall);
        if (a.eWall !== undefined) host.collision.eWall = Number(a.eWall);
        if (a.mass2d !== undefined) host.collision.mass2d = Number(a.mass2d);
        if (a.ux !== undefined) host.collision.ux = Number(a.ux);
        if (a.uy !== undefined) host.collision.uy = Number(a.uy);
        if (a.vx !== undefined) host.collision.vx = Number(a.vx);
        if (a.vy !== undefined) host.collision.vy = Number(a.vy);
        await host.openTab('collisions');
        return formatCollision(host.collision);
      },
    },
    {
      name: 'mechanics_circle',
      description: 'Configure vertical circle (string or rod), conical pendulum, or banked track motion (M3).',
      parameters: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['vertical', 'conical', 'banked'] },
          support: { type: 'string', enum: ['string', 'rod'] },
          radius: { type: 'number' },
          uBottom: { type: 'number' },
          thetaDeg: { type: 'number' },
          cLength: { type: 'number' },
          cOmega: { type: 'number' },
          bRadius: { type: 'number' },
          bAngle: { type: 'number' },
          bSpeed: { type: 'number' },
          bMu: { type: 'number' },
        },
      },
      run: async (a) => {
        if (a.mode === 'vertical' || a.mode === 'conical' || a.mode === 'banked') host.circle.mode = a.mode;
        if (a.support === 'string' || a.support === 'rod') host.circle.support = a.support;
        if (a.radius !== undefined) host.circle.radius = Number(a.radius);
        if (a.uBottom !== undefined) host.circle.uBottom = Number(a.uBottom);
        if (a.thetaDeg !== undefined) host.circle.thetaDeg = Number(a.thetaDeg);
        if (a.cLength !== undefined) host.circle.cLength = Number(a.cLength);
        if (a.cOmega !== undefined) host.circle.cOmega = Number(a.cOmega);
        if (a.bRadius !== undefined) host.circle.bRadius = Number(a.bRadius);
        if (a.bAngle !== undefined) host.circle.bAngle = Number(a.bAngle);
        if (a.bSpeed !== undefined) host.circle.bSpeed = Number(a.bSpeed);
        if (a.bMu !== undefined) host.circle.bMu = Number(a.bMu);
        await host.openTab('circle');
        return formatCircle(host.circle);
      },
    },
    {
      name: 'mechanics_elastic',
      description: 'Configure an elastic string or spring undergoing vertical SHM (with optional slack free-fall check, M3).',
      parameters: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['string', 'spring'] },
          mass: { type: 'number' },
          naturalLength: { type: 'number' },
          modulus: { type: 'number' },
          startExt: { type: 'number' },
        },
      },
      run: async (a) => {
        if (a.kind === 'string' || a.kind === 'spring') host.elastic.kind = a.kind;
        if (a.mass !== undefined) host.elastic.mass = Number(a.mass);
        if (a.naturalLength !== undefined) host.elastic.naturalLength = Number(a.naturalLength);
        if (a.modulus !== undefined) host.elastic.modulus = Number(a.modulus);
        if (a.startExt !== undefined) host.elastic.startExt = Number(a.startExt);
        await host.openTab('elastic');
        return formatElastic(host.elastic);
      },
    },
  ]);
}
