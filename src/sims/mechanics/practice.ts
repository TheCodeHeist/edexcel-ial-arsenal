/* Procedural Edexcel IAL M1–M3 exam-style questions built directly from ./physics.ts (g = 9.8). */

import {
  G, fmt, solveInclined, solvePulley, solveBeam, solveLadder,
  solveCollision1D, solveConicalPendulum, solveVerticalCircle, solveElasticShm,
} from './physics';

export type Topic = 'slopes' | 'pulleys' | 'moments' | 'collisions' | 'energy_com' | 'circle' | 'elastic_shm';

export const TOPICS: [Topic | 'all', string][] = [
  ['all', 'Mixed (M1–M3)'],
  ['slopes', 'Inclined planes & friction (M1)'],
  ['pulleys', 'Connected particles & pulleys (M1)'],
  ['moments', 'Moments & ladders (M1/M2)'],
  ['collisions', 'Impulse & restitution (M1/M2)'],
  ['energy_com', 'Work, energy & CoM (M2/M3)'],
  ['circle', 'Circular motion (M3)'],
  ['elastic_shm', 'Hooke’s law & SHM (M3)'],
];

export const TOPIC_NAME = Object.fromEntries(TOPICS) as Record<Topic | 'all', string>;

export const SPEC: Record<Topic | 'all', string> = {
  all: 'M1–M3',
  slopes: 'M1.4/1.5',
  pulleys: 'M1.4',
  moments: 'M1.6/2.5',
  collisions: 'M1.4/2.4',
  energy_com: 'M2.2/2.3',
  circle: 'M3.4',
  elastic_shm: 'M3.2/3.3',
};

export const TOPIC_SPEC_LINKS: Record<Topic, { id: string; label: string }[]> = {
  slopes: [{ id: 'M1.4.4', label: 'Friction moving' }, { id: 'M1.5.1', label: 'Resolving' }],
  pulleys: [{ id: 'M1.4.2', label: 'Connected particles' }, { id: 'M1.1.1', label: 'Assumptions' }],
  moments: [{ id: 'M1.6.1', label: 'Moments' }, { id: 'M2.5.2', label: 'Ladder eqm' }],
  collisions: [{ id: 'M1.4.3', label: 'Impulse & CLM' }, { id: 'M2.4.2', label: 'Restitution' }],
  energy_com: [{ id: 'M2.3.1', label: 'Work & energy' }, { id: 'M2.2.2', label: 'Laminas CoM' }, { id: 'M3.5.1', label: '3D solids CoM' }],
  circle: [{ id: 'M3.4.3', label: 'Conical pendulum' }, { id: 'M3.4.4', label: 'Vertical circle' }],
  elastic_shm: [{ id: 'M3.2.1', label: 'Hooke’s law' }, { id: 'M3.3.3', label: 'Elastic SHM' }],
};

export type Figure =
  | { kind: 'slope'; theta: number; mass: number; mu: number; pull: number }
  | { kind: 'pulley'; setup: 'atwood' | 'table' | 'slope'; m1: number; m2: number }
  | { kind: 'circle'; r: number; uSqFactor: number; support: 'string' | 'rod' }
  | { kind: 'table'; head: string[]; rows: (string | number)[][] };

export interface Question {
  topic: Topic;
  prompt: string;
  options: string[];
  answer: string;
  working: string[];
  why: string;
  figure?: Figure;
}

const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function uniqueOptions(answer: string, distractors: string[]): string[] {
  const out = [answer];
  for (const d of distractors) {
    if (d && !out.includes(d)) out.push(d);
    if (out.length === 4) break;
  }
  let guard = 1;
  while (out.length < 4 && guard < 20) {
    const m = answer.match(/^(-?\d+(?:\.\d+)?)(.*)$/);
    const cand = m
      ? `${(Number(m[1]) + (guard % 2 === 0 ? 1 : -1) * 0.7 * guard).toFixed(2)}${m[2]}`
      : `${answer} (${guard})`;
    if (!out.includes(cand)) out.push(cand);
    guard++;
  }
  return shuffle(out);
}

function genSlopes(): Question {
  const mass = pick([4, 5, 6, 8]);
  const angleDeg = pick([25, 30, 35, 40]);
  const mu = pick([0.15, 0.2, 0.25, 0.3]);
  const pullForce = pick([0, 40, 55]);
  const sol = solveInclined({ mass, angleDeg, mu, pullForce, pullAngleDeg: 0, pullRelativeTo: 'slope', distance: 5, initialSpeed: 0 });
  const ans = `${fmt(Math.abs(sol.aUp), 2)} m s⁻²`;
  const wrongSinCos = `${fmt(Math.abs((pullForce - mass * G * Math.cos(sol.theta) - mu * mass * G * Math.sin(sol.theta)) / mass), 2)} m s⁻²`;
  const wrongNoMu = `${fmt(Math.abs((pullForce - mass * G * Math.sin(sol.theta)) / mass), 2)} m s⁻²`;
  const wrong981 = `${fmt(Math.abs(sol.aUp) * (9.81 / 9.8), 2)} m s⁻²`;
  return {
    topic: 'slopes',
    prompt: `A particle of mass ${mass} kg rests on a rough plane inclined at ${angleDeg}° (μ = ${mu}). ${pullForce > 0 ? `A force of ${pullForce} N acts parallel up the plane.` : 'It is released from rest.'} Find the magnitude of its acceleration (take g = 9.8 m s⁻²).`,
    options: uniqueOptions(ans, [wrongSinCos, wrongNoMu, wrong981]),
    answer: ans,
    figure: { kind: 'slope', theta: angleDeg, mass, mu, pull: pullForce },
    working: [
      `R = ${mass}g cos ${angleDeg}° = ${fmt(sol.R, 2)} N`,
      `F_max = ${mu} × ${fmt(sol.R, 2)} = ${fmt(sol.fMax, 2)} N`,
      `Along plane: |a| = ${ans}`,
    ],
    why: 'Resolve perpendicular to get R = mg cos θ first, multiply by μ for friction, then apply F = ma parallel to the slope.',
  };
}

function genPulleys(): Question {
  const setup = pick(['atwood', 'table'] as const);
  const m1 = pick([2, 3, 4]);
  const m2 = m1 + pick([2, 3, 4]);
  const mu = setup === 'table' ? pick([0.2, 0.25, 0.3]) : 0;
  const sol = solvePulley({ setup, m1, m2, mu, angleDeg: 30, dropHeight: 2 });
  const askTension = Math.random() < 0.5;
  const ans = askTension ? `${fmt(sol.T, 2)} N` : `${fmt(sol.a, 2)} m s⁻²`;
  const wrongHalf = askTension ? `${fmt(m2 * G, 2)} N` : `${fmt((m2 * G) / m1, 2)} m s⁻²`;
  const wrongDiff = askTension ? `${fmt(sol.T * 0.78, 2)} N` : `${fmt((m2 * G) / (m1 + m2), 2)} m s⁻²`;
  const wrongAdd = askTension ? `${fmt(m1 * G, 2)} N` : `${fmt(sol.a + 1.4, 2)} m s⁻²`;
  return {
    topic: 'pulleys',
    prompt: setup === 'atwood'
      ? `Particles of mass ${m1} kg and ${m2} kg are connected by a light inextensible string over a smooth pulley. Find the ${askTension ? 'tension T in the string' : 'acceleration of the system'}.`
      : `A ${m1} kg block on a rough horizontal table (μ = ${mu}) is joined by a light string over a smooth pulley at the edge to a hanging ${m2} kg mass. Find the ${askTension ? 'tension T' : 'acceleration a'}.`,
    options: uniqueOptions(ans, [wrongHalf, wrongDiff, wrongAdd]),
    answer: ans,
    figure: { kind: 'pulley', setup, m1, m2 },
    working: [sol.eq1, sol.eq2, `Solve simultaneously → a = ${fmt(sol.a, 3)} m s⁻², T = ${fmt(sol.T, 2)} N`],
    why: 'Write two separate F = ma equations (one per particle) and add them to eliminate T before substituting back.',
  };
}

function genMoments(): Question {
  if (Math.random() < 0.55) {
    const beamLength = 8;
    const beamMass = pick([12, 16, 20]);
    const xB = 6;
    const sol = solveBeam({ length: beamLength, beamMass, comPos: 4, supportA: 1.5, supportB: xB, loads: [{ x: 3, mass: 12 }] });
    const ans = `${fmt(sol.RB, 1)} N`;
    return {
      topic: 'moments',
      prompt: `A uniform ${beamLength} m beam of mass ${beamMass} kg rests on supports A at 1.5 m and B at 6 m. A 12 kg mass is placed at 3 m from the left end. Find the reaction at B.`,
      options: uniqueOptions(ans, [`${fmt(sol.RA, 1)} N`, `${fmt(sol.totalWeight / 2, 1)} N`, `${fmt((sol.momentAboutA / xB), 1)} N`]),
      answer: ans,
      working: [
        `Take moments about A (1.5 m): R_B × (6 − 1.5) = ${beamMass}g(4 − 1.5) + 12g(3 − 1.5)`,
        `4.5 R_B = ${fmt(sol.momentAboutA, 1)} → R_B = ${ans}`,
      ],
      why: 'Always measure every moment arm from the pivot (A at 1.5 m), not from the left end of the beam.',
    };
  }
  const M = pick([10, 14, 18]);
  const angleDeg = pick([45, 50, 60]);
  const lad = solveLadder({ length: 4, ladderMass: M, comFrac: 0.5, angleDeg, muGround: 0.6, muWall: 0, personMass: 0, personFrac: 0.5 });
  const ans = fmt(lad.muMinGround, 3);
  return {
    topic: 'moments',
    prompt: `A uniform ladder of mass ${M} kg rests at ${angleDeg}° to rough horizontal ground against a smooth vertical wall. Find the minimum coefficient of friction μ at the ground for equilibrium.`,
    options: uniqueOptions(ans, [fmt(Math.tan(lad.theta), 3), fmt(0.5 * Math.tan(lad.theta), 3), fmt(lad.muMinGround * 2, 3)]),
    answer: ans,
    working: [
      `M(base): R_w L sin ${angleDeg}° = Mg(½L) cos ${angleDeg}° → R_w = ${fmt(lad.Rw, 2)} N`,
      `F_g = R_w and R_g = Mg → μ_min = F_g / R_g = ½ cot ${angleDeg}° = ${ans}`,
    ],
    why: 'With a smooth wall, vertical reaction R_g equals total weight Mg and horizontal friction F_g balances R_w.',
  };
}

function genCollisions(): Question {
  const mA = pick([2, 3, 4]);
  const mB = pick([2, 3, 5]);
  const uA = pick([5, 6, 8]);
  const uB = pick([-2, 0, 1]);
  const e = pick([0.4, 0.5, 0.75]);
  const col = solveCollision1D({ mA, mB, uA, uB, e, hasWall: false, wallDist: 6, eWall: 1 });
  const ans = `${fmt(col.vB1, 2)} m s⁻¹`;
  const wrongSign = `${fmt(col.vA1, 2)} m s⁻¹`;
  const wrongCoal = `${fmt((mA * uA + mB * uB) / (mA + mB), 2)} m s⁻¹`;
  const wrongOppE = `${fmt(((mA * uA + mB * uB) - mA * e * (uA - uB)) / (mA + mB), 2)} m s⁻¹`;
  return {
    topic: 'collisions',
    prompt: `Sphere A (${mA} kg, velocity ${uA} m s⁻¹) collides directly with sphere B (${mB} kg, velocity ${uB} m s⁻¹) with e = ${e}. Find the velocity v_B of B after impact.`,
    options: uniqueOptions(ans, [wrongSign, wrongCoal, wrongOppE]),
    answer: ans,
    figure: {
      kind: 'table',
      head: ['Sphere', 'Mass', 'Before u', 'Restitution e'],
      rows: [['A', `${mA} kg`, `${uA} m s⁻¹`, String(e)], ['B', `${mB} kg`, `${uB} m s⁻¹`, String(e)]],
    },
    working: [
      `CLM: ${mA}(${uA}) + ${mB}(${uB}) = ${mA}v_A + ${mB}v_B`,
      `NLR: v_B − v_A = ${e}(${uA} − ${uB})`,
      `Solve simultaneously → v_A = ${fmt(col.vA1, 2)}, v_B = ${ans}`,
    ],
    why: 'Keep track of positive direction signs carefully in both CLM and Newton’s Law of Restitution (v_B − v_A = e(u_A − u_B)).',
  };
}

function genEnergyCom(): Question {
  if (Math.random() < 0.5) {
    const r = pick([2, 3]);
    const h = pick([4, 8]);
    const yBar = h / 4;
    const ans = `${fmt(yBar, 2)} m above base`;
    return {
      topic: 'energy_com',
      prompt: `From the Edexcel M3 formula book, how far above its flat circular base does the centre of mass of a solid right circular cone of radius ${r} m and height ${h} m lie?`,
      options: uniqueOptions(ans, [`${fmt(h / 3, 2)} m above base`, `${fmt(h / 2, 2)} m above base`, `${fmt((3 * h) / 4, 2)} m above base`]),
      answer: ans,
      working: [
        `Solid cone CoM is ¼h above the base on the symmetry axis (conical shell is ⅓h).`,
        `¼ × ${h} = ${ans}`,
      ],
      why: 'Do not confuse solid cones (¼h above base) with conical shells (⅓h above base)!',
    };
  }
  const m = pick([800, 1000, 1200]);
  const v = pick([15, 20, 25]);
  const pKW = pick([24, 30, 40]);
  const driving = (pKW * 1000) / v;
  const sinA = 1 / 20;
  const res = driving - m * G * sinA;
  const ans = `${fmt(res, 0)} N`;
  return {
    topic: 'energy_com',
    prompt: `A ${m} kg car travels at steady speed ${v} m s⁻¹ up a slope of sin⁻¹(1/20) with engine power ${pKW} kW. Find the constant resistance force.`,
    options: uniqueOptions(ans, [`${fmt(driving, 0)} N`, `${fmt(driving + m * G * sinA, 0)} N`, `${fmt(m * G * sinA, 0)} N`]),
    answer: ans,
    working: [
      `Driving force F = P / v = ${pKW * 1000} / ${v} = ${fmt(driving, 1)} N`,
      `Constant speed → F − mg sin θ − R = 0 → R = ${fmt(driving, 1)} − ${fmt(m * G * sinA, 1)} = ${ans}`,
    ],
    why: 'On a slope at constant speed, driving force must overcome BOTH the resistance R and the downhill weight component mg sin θ.',
  };
}

function genCircle(): Question {
  if (Math.random() < 0.55) {
    const r = pick([0.8, 1.0, 1.5, 2.0]);
    const support = Math.random() < 0.65 ? 'string' : 'rod';
    const vc = solveVerticalCircle(1, r, 10, support, 0);
    const factor = support === 'string' ? 5 : 4;
    const ans = `${fmt(vc.uFull, 2)} m s⁻¹`;
    return {
      topic: 'circle',
      prompt: `A particle is attached to a light ${support === 'string' ? 'inextensible string' : 'rod'} of length ${r} m and projected horizontally from the lowest point. Find the minimum speed u at the bottom to complete full vertical circles.`,
      options: uniqueOptions(ans, [
        `${fmt(Math.sqrt((support === 'string' ? 4 : 5) * G * r), 2)} m s⁻¹`,
        `${fmt(Math.sqrt(2 * G * r), 2)} m s⁻¹`,
        `${fmt(Math.sqrt(3 * G * r), 2)} m s⁻¹`,
      ]),
      answer: ans,
      figure: { kind: 'circle', r, uSqFactor: factor, support },
      working: [
        support === 'string'
          ? `String needs v_top ≥ √(gr) so T_top ≥ 0 → ½u² = ½gr + 2gr → u = √(5gr)`
          : `Light rod only needs v_top ≥ 0 → ½u² = 2gr → u = √(4gr)`,
        `u = √(${factor} × 9.8 × ${r}) = ${ans}`,
      ],
      why: 'A string requires tension ≥ 0 at the top (u² ≥ 5gr), whereas a rigid light rod can supply outward thrust so it only needs v_top > 0 (u² > 4gr).',
    };
  }
  const l = pick([0.8, 1.25, 1.6]);
  const wMin = solveConicalPendulum(1, l, 1).wMin;
  const ans = `${fmt(wMin, 2)} rad s⁻¹`;
  return {
    topic: 'circle',
    prompt: `A conical pendulum has string length ${l} m. Above what angular speed ω does the bob lift away from the downward vertical?`,
    options: uniqueOptions(ans, [
      `${fmt(Math.sqrt(G * l), 2)} rad s⁻¹`,
      `${fmt(G / l, 2)} rad s⁻¹`,
      `${fmt(2 * wMin, 2)} rad s⁻¹`,
    ]),
    answer: ans,
    working: [
      `cos θ = g / (lω²) < 1 requires ω² > g / l`,
      `ω > √(9.8 / ${l}) = ${ans}`,
    ],
    why: 'Since cos θ = g / (lω²) ≤ 1, conical motion only exists once ω exceeds √(g/l).',
  };
}

function genElasticShm(): Question {
  const m = pick([1.5, 2, 2.5]);
  const l = pick([0.8, 1.0, 1.25]);
  const lam = pick([24, 39.2, 49]);
  const sol = solveElasticShm({ kind: 'spring', mass: m, naturalLength: l, modulus: lam, startExt: l * 1.4 });
  const askPeriod = Math.random() < 0.5;
  const ans = askPeriod ? `${fmt(sol.periodShm, 3)} s` : `${fmt(sol.eqExt, 3)} m`;
  return {
    topic: 'elastic_shm',
    prompt: askPeriod
      ? `A ${m} kg mass hangs on a light spring (natural length ${l} m, modulus λ = ${lam} N) and oscillates vertically. Find the period of SHM.`
      : `A ${m} kg mass hangs in equilibrium from an elastic string of natural length ${l} m and modulus λ = ${lam} N. Find the equilibrium extension.`,
    options: uniqueOptions(ans, askPeriod
      ? [`${fmt(sol.periodShm / 2, 3)} s`, `${fmt(2 * Math.PI * Math.sqrt(l / G), 3)} s`, `${fmt(sol.omega, 3)} s`]
      : [`${fmt(sol.eqExt * 2, 3)} m`, `${fmt((m * G * lam) / l, 3)} m`, `${fmt(sol.eqExt / 2, 3)} m`]),
    answer: ans,
    working: [
      `Hooke’s law stiffness k = λ / l = ${lam} / ${l} = ${fmt(sol.k, 2)} N m⁻¹`,
      `Equilibrium extension e = mg / k = (${m} × 9.8) / ${fmt(sol.k, 2)} = ${fmt(sol.eqExt, 4)} m`,
      ...(askPeriod ? [`ω = √(k/m) = ${fmt(sol.omega, 3)} rad s⁻¹ → T = 2π/ω = ${ans}`] : []),
    ],
    why: 'Stiffness is λ/l, equilibrium tension equals mg, and vertical SHM period depends only on k and m (2π√(ml/λ)).',
  };
}

const GEN: Record<Topic, () => Question> = {
  slopes: genSlopes,
  pulleys: genPulleys,
  moments: genMoments,
  collisions: genCollisions,
  energy_com: genEnergyCom,
  circle: genCircle,
  elastic_shm: genElasticShm,
};

const ALL = Object.keys(GEN) as Topic[];

export function newQuestion(topic: Topic | 'all'): Question {
  const chosen = topic === 'all' ? pick(ALL) : topic;
  return GEN[chosen]();
}
