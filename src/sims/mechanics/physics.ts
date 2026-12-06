/* Pure mechanics solvers for Stats-matched Edexcel IAL M1–M3 (WME01, WME02, WME03).
   Uses Edexcel's standard gravitational acceleration g = 9.8 m s^-2 and formula-book centroids. */

export const G = 9.8;

export const deg2rad = (deg: number) => (deg * Math.PI) / 180;
export const rad2deg = (rad: number) => (rad * 180) / Math.PI;

export function fmt(v: number, dp = 2): string {
  if (!Number.isFinite(v)) return '∞';
  const r = Number(v.toFixed(dp));
  return Object.is(r, -0) ? (0).toFixed(dp) : r.toFixed(dp);
}

export function fmtTrim(v: number, maxDp = 3): string {
  if (!Number.isFinite(v)) return '∞';
  const r = Number(v.toFixed(maxDp));
  return String(Object.is(r, -0) ? 0 : r);
}

/* ---------- M1 / M2: Inclined Plane, Friction & Work-Energy ---------- */

export interface InclinedInput {
  mass: number;
  angleDeg: number;
  mu: number;
  pullForce: number;
  pullAngleDeg: number;
  pullRelativeTo: 'slope' | 'horizontal';
  distance: number;
  initialSpeed: number;
}

export function solveInclined(inp: InclinedInput) {
  const m = Math.max(0.2, inp.mass);
  const thetaDeg = Math.max(0, Math.min(80, inp.angleDeg));
  const theta = deg2rad(thetaDeg);
  const mu = Math.max(0, inp.mu);
  const P = Math.max(0, inp.pullForce);
  const alphaDeg = Math.max(-45, Math.min(75, inp.pullAngleDeg));
  const d = Math.max(0.5, inp.distance);
  const u = Math.max(0, inp.initialSpeed);

  const w = m * G;
  const wPar = w * Math.sin(theta);
  const wPerp = w * Math.cos(theta);

  let pPar = 0;
  let pPerp = 0; // positive = lifting perpendicular away from plane
  if (inp.pullRelativeTo === 'slope') {
    const a = deg2rad(alphaDeg);
    pPar = P * Math.cos(a);
    pPerp = P * Math.sin(a);
  } else {
    // Horizontal force P pushing rightwards towards incline
    pPar = P * Math.cos(theta);
    pPerp = -P * Math.sin(theta);
  }

  const rawR = wPerp - pPerp;
  const liftsOff = rawR < -1e-6;
  const R = Math.max(0, rawR);
  const fMax = mu * R;

  // Driving force up the slope (excluding friction)
  const drive = pPar - wPar;

  let status: 'up' | 'down' | 'equilibrium' | 'decel_up' = 'equilibrium';
  let frictionSigned = 0; // positive = up slope, negative = down slope
  let aUp = 0; // acceleration up the slope

  if (u > 1e-6) {
    // Initially moving up the slope: friction always acts down the slope (-fMax)
    frictionSigned = -fMax;
    aUp = (drive - fMax) / m;
    status = aUp >= 0 ? 'up' : 'decel_up';
  } else if (Math.abs(drive) <= fMax + 1e-9) {
    status = 'equilibrium';
    frictionSigned = -drive;
    aUp = 0;
  } else if (drive > fMax) {
    status = 'up';
    frictionSigned = -fMax;
    aUp = (drive - fMax) / m;
  } else {
    status = 'down';
    frictionSigned = fMax;
    aUp = (drive + fMax) / m;
  }

  const limiting = status === 'equilibrium' && Math.abs(Math.abs(drive) - fMax) <= Math.max(0.05, 0.02 * Math.max(1, fMax));

  // Kinematics & Work-Energy over path length s
  let sActual = d;
  let vEnd = 0;
  let stoppedEarly = false;
  let dirSign = 0; // +1 moving up, -1 moving down

  if (status === 'equilibrium') {
    sActual = 0;
    vEnd = 0;
    dirSign = 0;
  } else if (status === 'up') {
    dirSign = 1;
    vEnd = Math.sqrt(Math.max(0, u * u + 2 * aUp * d));
  } else if (status === 'decel_up') {
    dirSign = 1;
    const stopDist = u * u / (2 * Math.abs(aUp));
    if (d >= stopDist) {
      sActual = stopDist;
      vEnd = 0;
      stoppedEarly = true;
    } else {
      sActual = d;
      vEnd = Math.sqrt(Math.max(0, u * u + 2 * aUp * d));
    }
  } else {
    dirSign = -1;
    vEnd = Math.sqrt(Math.max(0, 2 * Math.abs(aUp) * d));
  }

  const deltaKE = 0.5 * m * (vEnd * vEnd - u * u);
  const deltaGPE = m * G * dirSign * sActual * Math.sin(theta);
  const wdPull = pPar * dirSign * sActual;
  const wdFriction = Math.abs(frictionSigned) * sActual;
  const powerEnd = Math.abs(pPar * vEnd);
  const travelTime = Math.abs(aUp) > 1e-9
    ? Math.abs(vEnd - u * dirSign) / Math.abs(aUp)
    : dirSign === 1 && u > 0
    ? sActual / u
    : 0;

  return {
    m, thetaDeg, theta, mu, P, w, wPar, wPerp, pPar, pPerp,
    R, liftsOff, fMax, drive,
    status, limiting,
    frictionSigned, frictionMag: Math.abs(frictionSigned),
    aUp, aMag: Math.abs(aUp),
    dirSign, sActual, stoppedEarly, vEnd, travelTime,
    deltaKE, deltaGPE, wdPull, wdFriction, powerEnd,
    limitingAngleDeg: rad2deg(Math.atan(mu)),
  };
}

/* ---------- M1: Pulleys & Connected Particles ---------- */

export interface PulleyInput {
  setup: 'atwood' | 'table' | 'slope';
  m1: number;
  m2: number;
  mu: number;
  angleDeg: number;
  dropHeight: number;
}

export function solvePulley(inp: PulleyInput) {
  const m1 = Math.max(0.5, inp.m1);
  const m2 = Math.max(0.5, inp.m2);
  const mu = Math.max(0, inp.mu);
  const thetaDeg = Math.max(10, Math.min(75, inp.angleDeg));
  const theta = deg2rad(thetaDeg);
  const h = Math.max(0.4, inp.dropHeight);

  let a = 0; // magnitude of acceleration in active direction
  let T = 0;
  let motion: 'm2_down' | 'm1_down' | 'rest' = 'rest';
  let R1 = m1 * G;
  let fMax = 0;
  let frictionSigned = 0; // + opposes m2 falling (down table/slope), - opposes m1 sliding down slope
  let pulleyForce = 0;
  let pulleyAngleDeg = 0; // direction wrt downward vertical (+ right, - left)
  let eq1 = '';
  let eq2 = '';
  let aAfterImpact = 0; // deceleration magnitude of m1 after string goes slack

  if (inp.setup === 'atwood') {
    pulleyAngleDeg = 0;
    const total = m1 + m2;
    if (Math.abs(m2 - m1) < 1e-9) {
      motion = 'rest';
      a = 0;
      T = m1 * G;
      eq1 = `m₁ at rest: T = m₁g = ${fmt(T, 2)} N`;
      eq2 = `m₂ at rest: T = m₂g = ${fmt(T, 2)} N`;
    } else if (m2 > m1) {
      motion = 'm2_down';
      a = ((m2 - m1) / total) * G;
      T = m1 * (G + a);
      eq1 = `For m₁ (up): T − ${m1}g = ${m1}a`;
      eq2 = `For m₂ (down): ${m2}g − T = ${m2}a`;
      aAfterImpact = G; // m1 keeps moving up under gravity only
    } else {
      motion = 'm1_down';
      a = ((m1 - m2) / total) * G;
      T = m2 * (G + a);
      eq1 = `For m₁ (down): ${m1}g − T = ${m1}a`;
      eq2 = `For m₂ (up): T − ${m2}g = ${m2}a`;
      aAfterImpact = G;
    }
    pulleyForce = 2 * T;
  } else if (inp.setup === 'table') {
    R1 = m1 * G;
    fMax = mu * R1;
    pulleyAngleDeg = -45; // down-and-left bisecting horizontal left + vertical down
    if (m2 * G <= fMax + 1e-9) {
      motion = 'rest';
      a = 0;
      T = m2 * G;
      frictionSigned = m2 * G;
      eq1 = `Equilibrium on table: F = T ≤ μR = ${fmt(fMax, 2)} N`;
      eq2 = `m₂ at rest: T = ${m2}g = ${fmt(T, 2)} N`;
    } else {
      motion = 'm2_down';
      frictionSigned = fMax;
      a = (m2 * G - fMax) / (m1 + m2);
      T = m2 * (G - a);
      eq1 = `On table (right): T − ${fmt(fMax, 2)} = ${m1}a`;
      eq2 = `Hanging (down): ${m2}g − T = ${m2}a`;
      aAfterImpact = mu * G;
    }
    pulleyForce = Math.SQRT2 * T;
  } else {
    R1 = m1 * G * Math.cos(theta);
    fMax = mu * R1;
    const drive = m2 * G - m1 * G * Math.sin(theta);
    const halfBetween = (Math.PI / 2 - theta) / 2;
    pulleyAngleDeg = -rad2deg(halfBetween);

    if (Math.abs(drive) <= fMax + 1e-9) {
      motion = 'rest';
      a = 0;
      T = m2 * G;
      frictionSigned = drive;
      eq1 = `Equilibrium on slope: |${fmt(drive, 2)}| ≤ F_max = ${fmt(fMax, 2)} N`;
      eq2 = `Hanging mass at rest: T = ${m2}g = ${fmt(T, 2)} N`;
    } else if (drive > fMax) {
      motion = 'm2_down';
      frictionSigned = fMax;
      a = (drive - fMax) / (m1 + m2);
      T = m2 * (G - a);
      eq1 = `On slope (up): T − ${m1}g sin ${thetaDeg}° − ${fmt(fMax, 2)} = ${m1}a`;
      eq2 = `Hanging (down): ${m2}g − T = ${m2}a`;
      aAfterImpact = G * (Math.sin(theta) + mu * Math.cos(theta));
    } else {
      motion = 'm1_down';
      frictionSigned = -fMax;
      a = (-drive - fMax) / (m1 + m2);
      T = m2 * (G + a);
      eq1 = `On slope (down): ${m1}g sin ${thetaDeg}° − T − ${fmt(fMax, 2)} = ${m1}a`;
      eq2 = `Hanging (up): T − ${m2}g = ${m2}a`;
      aAfterImpact = Math.max(0.01, G * (Math.cos(theta) * mu - Math.sin(theta)));
    }
    pulleyForce = 2 * T * Math.cos(halfBetween);
  }

  const vImpact = motion !== 'rest' ? Math.sqrt(2 * a * h) : 0;
  const tImpact = motion !== 'rest' && a > 1e-9 ? vImpact / a : 0;
  const sExtraAfterSlack = motion === 'm2_down' && aAfterImpact > 1e-9
    ? (vImpact * vImpact) / (2 * aAfterImpact)
    : 0;
  const tExtraAfterSlack = motion === 'm2_down' && aAfterImpact > 1e-9
    ? vImpact / aAfterImpact
    : 0;

  return {
    m1, m2, mu, thetaDeg, theta, h,
    a, T, motion, R1, fMax, frictionSigned,
    pulleyForce, pulleyAngleDeg,
    eq1, eq2,
    vImpact, tImpact, aAfterImpact, sExtraAfterSlack, tExtraAfterSlack,
  };
}

/* ---------- M1 / M2: Moments (Beam & Ladder) ---------- */

export interface BeamLoad {
  x: number;
  mass: number;
}

export interface BeamInput {
  length: number;
  beamMass: number;
  comPos: number;
  supportA: number;
  supportB: number;
  loads: BeamLoad[];
}

export function solveBeam(inp: BeamInput) {
  const L = Math.max(2, inp.length);
  const M = Math.max(1, inp.beamMass);
  const xG = Math.max(0, Math.min(L, inp.comPos));
  const xA = Math.max(0, Math.min(L - 0.5, Math.min(inp.supportA, inp.supportB - 0.5)));
  const xB = Math.max(xA + 0.5, Math.min(L, Math.max(inp.supportA, inp.supportB)));

  let totalMass = M;
  let momentAboutA = M * G * (xG - xA);
  for (const ld of inp.loads) {
    const px = Math.max(0, Math.min(L, ld.x));
    const pm = Math.max(0, ld.mass);
    totalMass += pm;
    momentAboutA += pm * G * (px - xA);
  }

  const totalWeight = totalMass * G;
  const span = xB - xA;
  const rawRB = momentAboutA / span;
  const rawRA = totalWeight - rawRB;

  let status: 'balanced' | 'tilt_left' | 'tilt_right' | 'limiting' = 'balanced';
  if (rawRA < -1e-4) status = 'tilt_right';
  else if (rawRB < -1e-4) status = 'tilt_left';
  else if (rawRA < 0.05 || rawRB < 0.05) status = 'limiting';

  const RA = Math.max(0, rawRA);
  const RB = Math.max(0, rawRB);

  // Max extra mass at right end (L) before tilting about B (if overhang exists)
  const rightOverhang = L - xB;
  let maxEndMassRight: number | null = null;
  if (rightOverhang > 1e-6 && rawRA >= 0) {
    // At tilting about B: net clockwise moment about B from extra mass <= net anticlockwise moment from existing weight
    let existingCCWAboutB = M * G * (xB - xG);
    for (const ld of inp.loads) existingCCWAboutB += Math.max(0, ld.mass) * G * (xB - Math.max(0, Math.min(L, ld.x)));
    maxEndMassRight = Math.max(0, existingCCWAboutB / (G * rightOverhang));
  }

  return {
    L, M, xG, xA, xB, totalWeight, momentAboutA,
    rawRA, rawRB, RA, RB, status, maxEndMassRight,
  };
}

export interface LadderInput {
  length: number;
  ladderMass: number;
  comFrac: number;
  angleDeg: number;
  muGround: number;
  muWall: number;
  personMass: number;
  personFrac: number;
}

export function solveLadder(inp: LadderInput) {
  const L = Math.max(2, inp.length);
  const M = Math.max(2, inp.ladderMass);
  const c = Math.max(0.1, Math.min(0.9, inp.comFrac));
  const thetaDeg = Math.max(20, Math.min(82, inp.angleDeg));
  const theta = deg2rad(thetaDeg);
  const muG = Math.max(0.02, inp.muGround);
  const muW = Math.max(0, inp.muWall);
  const mp = Math.max(0, inp.personMass);
  const pf = Math.max(0, Math.min(1, inp.personFrac));

  const denom = Math.sin(theta) + muW * Math.cos(theta);
  const momentTorqueFactor = (M * c + mp * pf) * G * Math.cos(theta);
  const Rw = momentTorqueFactor / denom;
  const Fw = muW * Rw; // upward friction from wall (0 when smooth)
  const Rg = (M + mp) * G - Fw;
  const FgNeeded = Rw;
  const fGroundMax = muG * Rg;
  const muMinGround = Rg > 1e-9 ? FgNeeded / Rg : Infinity;
  const slips = FgNeeded > fGroundMax + 1e-9;

  // Max fraction along ladder a climber of mass mp can reach before slipping
  let maxClimbFrac: number | null = null;
  if (mp > 1e-6) {
    const C = (M * c * G * Math.cos(theta)) / denom;
    const K = (mp * G * Math.cos(theta)) / denom;
    const fFrac = (muG * (M + mp) * G) / (1 + muG * muW);
    maxClimbFrac = (fFrac - C) / K;
  }

  return {
    L, M, c, thetaDeg, theta, muG, muW, mp, pf,
    Rw, Fw, Rg, FgNeeded, fGroundMax, muMinGround, slips,
    maxClimbFrac,
  };
}

/* ---------- M1 / M2: Collisions & Vector Impulse ---------- */

export interface Collision1DInput {
  mA: number;
  mB: number;
  uA: number;
  uB: number;
  e: number;
  hasWall: boolean;
  wallDist: number;
  eWall: number;
}

export function solveCollision1D(inp: Collision1DInput) {
  const mA = Math.max(0.2, inp.mA);
  const mB = Math.max(0.2, inp.mB);
  const uA = inp.uA;
  const uB = inp.uB;
  const e = Math.max(0, Math.min(1, inp.e));
  const eWall = Math.max(0, Math.min(1, inp.eWall));
  const wallDist = Math.max(2, inp.wallDist);

  const willCollide = uA > uB + 1e-9;
  const keBefore = 0.5 * mA * uA * uA + 0.5 * mB * uB * uB;

  if (!willCollide) {
    return {
      willCollide: false,
      mA, mB, uA, uB, e,
      vA1: uA, vB1: uB,
      impulse1OnB: 0, keBefore, keAfter1: keBefore, keLoss1: 0,
      hitsWall: false, vBWall: uB, wallImpulseMag: 0,
      secondCollision: false, vA2: uA, vB2: uB,
    };
  }

  const vA1 = (mA * uA + mB * uB - mB * e * (uA - uB)) / (mA + mB);
  const vB1 = vA1 + e * (uA - uB);
  const impulse1OnB = mB * (vB1 - uB);
  const keAfter1 = 0.5 * mA * vA1 * vA1 + 0.5 * mB * vB1 * vB1;
  const keLoss1 = Math.max(0, keBefore - keAfter1);

  const hitsWall = inp.hasWall && vB1 > 1e-6;
  const vBWall = hitsWall ? -eWall * vB1 : vB1;
  const wallImpulseMag = hitsWall ? mB * Math.abs(vBWall - vB1) : 0;

  // Second collision between A and B happens if B rebounds left towards A faster than A is moving left (vA1 > vBWall)
  const secondCollision = hitsWall && vA1 > vBWall + 1e-6;
  let vA2 = vA1;
  let vB2 = vBWall;
  if (secondCollision) {
    // Rebound towards left means relative velocity sign flips: vB2 - vA2 = e(vA1 - vBWall)?
    // Wait: during second impact, A (left) and B (right) approach each other with relative speed (vA1 - vBWall).
    // Separation after impact has B going >= A: vB2 - vA2 = e(vA1 - vBWall) because A is still on the left of B!
    vA2 = (mA * vA1 + mB * vBWall - mB * e * (vA1 - vBWall)) / (mA + mB);
    vB2 = vA2 + e * (vA1 - vBWall);
  }

  return {
    willCollide: true,
    mA, mB, uA, uB, e, eWall, wallDist,
    vA1, vB1, impulse1OnB, keBefore, keAfter1, keLoss1,
    hitsWall, vBWall, wallImpulseMag,
    secondCollision, vA2, vB2,
  };
}

export function solveImpulse2D(m: number, ux: number, uy: number, vx: number, vy: number) {
  const mass = Math.max(0.1, m);
  const ix = mass * (vx - ux);
  const iy = mass * (vy - uy);
  const iMag = Math.hypot(ix, iy);
  const uMag = Math.hypot(ux, uy);
  const vMag = Math.hypot(vx, vy);
  const angleDeg = iMag > 1e-9 ? rad2deg(Math.atan2(iy, ix)) : 0;
  const dot = ux * vx + uy * vy;
  const deflectionDeg = uMag > 1e-9 && vMag > 1e-9
    ? rad2deg(Math.acos(Math.max(-1, Math.min(1, dot / (uMag * vMag)))))
    : 0;
  const keDelta = 0.5 * mass * (vMag * vMag - uMag * uMag);
  return { mass, ix, iy, iMag, uMag, vMag, angleDeg, deflectionDeg, keDelta };
}

/* ---------- M2 / M3: Centres of Mass ---------- */

export interface LaminaPiece {
  id: string;
  label: string;
  kind: 'rect' | 'tri';
  x: number;
  y: number;
  w: number;
  h: number;
  sign: 1 | -1;
}

export function solveLaminaCoM(pieces: LaminaPiece[], pivot: { x: number; y: number }) {
  const rows = pieces.map((pc) => {
    const rawArea = pc.kind === 'rect' ? Math.abs(pc.w * pc.h) : 0.5 * Math.abs(pc.w * pc.h);
    const area = pc.sign * rawArea;
    const cx = pc.kind === 'rect' ? pc.x + pc.w / 2 : pc.x + pc.w / 3;
    const cy = pc.kind === 'rect' ? pc.y + pc.h / 2 : pc.y + pc.h / 3;
    return { ...pc, area, cx, cy, ax: area * cx, ay: area * cy };
  });

  const totalArea = rows.reduce((s, r) => s + r.area, 0);
  const sumAx = rows.reduce((s, r) => s + r.ax, 0);
  const sumAy = rows.reduce((s, r) => s + r.ay, 0);
  const valid = totalArea > 1e-6;
  const xBar = valid ? sumAx / totalArea : 0;
  const yBar = valid ? sumAy / totalArea : 0;

  // Angle from vertical downward vector when suspended from pivot
  const dx = xBar - pivot.x;
  const dy = yBar - pivot.y;
  const angleFromHorizontalDeg = rad2deg(Math.atan2(Math.abs(dy), Math.abs(dx)));
  const hangTiltDeg = rad2deg(Math.atan2(dx, -dy)); // rotation needed in screen coords (y up) so G sits directly below pivot

  return { rows, totalArea, sumAx, sumAy, valid, xBar, yBar, angleFromHorizontalDeg, hangTiltDeg };
}

export interface SolidPiece {
  id: string;
  label: string;
  kind: 'cylinder' | 'cone' | 'hemisphere' | 'cone_shell' | 'hemi_shell';
  r: number;
  h: number;
  baseY: number;
  dir: 1 | -1; // +1 points up from baseY, -1 points down from baseY
  sign: 1 | -1;
}

export function solveSolid3DCoM(pieces: SolidPiece[], baseRadius: number) {
  const rows = pieces.map((sp) => {
    const r = Math.max(0.1, sp.r);
    const h = Math.max(0.1, sp.h);
    let measure = 0;
    let yLoc = 0;
    let formula = '';
    if (sp.kind === 'cylinder') {
      measure = Math.PI * r * r * h;
      yLoc = h / 2;
      formula = '½h from base';
    } else if (sp.kind === 'cone') {
      measure = (Math.PI * r * r * h) / 3;
      yLoc = h / 4;
      formula = '¼h from base (M3 booklet)';
    } else if (sp.kind === 'hemisphere') {
      measure = (2 * Math.PI * r * r * r) / 3;
      yLoc = (3 * r) / 8;
      formula = '⅜r from plane face (M3 booklet)';
    } else if (sp.kind === 'cone_shell') {
      measure = Math.PI * r * Math.hypot(r, h);
      yLoc = h / 3;
      formula = '⅓h from base (M3 booklet)';
    } else {
      measure = 2 * Math.PI * r * r;
      yLoc = r / 2;
      formula = '½r from plane face (M3 booklet)';
    }
    const signedMeasure = sp.sign * measure;
    const cy = sp.baseY + sp.dir * yLoc;
    return { ...sp, measure: signedMeasure, cy, my: signedMeasure * cy, formula };
  });

  const totalMeasure = rows.reduce((s, r) => s + r.measure, 0);
  const sumMy = rows.reduce((s, r) => s + r.my, 0);
  const valid = totalMeasure > 1e-6;
  const yBar = valid ? sumMy / totalMeasure : 0;
  const toppleDeg = valid && yBar > 1e-6 ? rad2deg(Math.atan(Math.max(0.1, baseRadius) / yBar)) : 90;

  return { rows, totalMeasure, sumMy, valid, yBar, toppleDeg };
}

/* ---------- M3: Circular Motion ---------- */

export function solveConicalPendulum(m: number, l: number, omega: number) {
  const mass = Math.max(0.1, m);
  const len = Math.max(0.2, l);
  const w = Math.max(0.1, omega);
  const wMin = Math.sqrt(G / len);

  if (w <= wMin + 1e-9) {
    return {
      mass, len, omega: w, wMin, isConical: false,
      thetaDeg: 0, radius: 0, speed: 0, tension: mass * G, period: 0,
    };
  }
  const cosTheta = Math.min(1, Math.max(0.01, G / (len * w * w)));
  const theta = Math.acos(cosTheta);
  const radius = len * Math.sin(theta);
  const tension = mass * len * w * w;
  const speed = radius * w;
  const period = (2 * Math.PI) / w;
  return {
    mass, len, omega: w, wMin, isConical: true,
    thetaDeg: rad2deg(theta), radius, speed, tension, period,
  };
}

export function solveBankedTrack(m: number, r: number, bankDeg: number, speed: number, mu: number) {
  const mass = Math.max(50, m);
  const rad = Math.max(5, r);
  const deg = Math.max(1, Math.min(60, bankDeg));
  const theta = deg2rad(deg);
  const v = Math.max(0, speed);
  const muClamped = Math.max(0, mu);

  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const tanT = Math.tan(theta);

  const vOpt = Math.sqrt(rad * G * tanT);

  // Solving R cos θ ∓ F sin θ = mg and R sin θ ± F cos θ = mv²/r with F positive down-slope:
  const ac = (v * v) / rad;
  const R = mass * (G * cosT + ac * sinT);
  const F_down = mass * (ac * cosT - G * sinT); // positive => friction acts down slope (v > vOpt)
  const fMax = muClamped * R;

  const numMax = tanT + muClamped;
  const denMax = 1 - muClamped * tanT;
  const vMax = denMax > 1e-6 ? Math.sqrt((rad * G * numMax) / denMax) : Infinity;

  const numMin = tanT - muClamped;
  const vMin = numMin > 0 ? Math.sqrt((rad * G * numMin) / (1 + muClamped * tanT)) : 0;

  let status: 'opt' | 'stable_out' | 'stable_in' | 'slip_out' | 'slip_in' = 'opt';
  if (Math.abs(F_down) < 0.5) status = 'opt';
  else if (F_down > fMax + 1e-6) status = 'slip_out';
  else if (F_down < -fMax - 1e-6) status = 'slip_in';
  else if (F_down > 0) status = 'stable_out';
  else status = 'stable_in';

  return {
    mass, rad, deg, v, mu: muClamped,
    vOpt, R, F_down, fMax, vMin, vMax, status,
  };
}

export function solveVerticalCircle(
  m: number,
  r: number,
  uBottom: number,
  support: 'string' | 'rod',
  thetaDeg: number,
) {
  const mass = Math.max(0.1, m);
  const rad = Math.max(0.2, r);
  const u = Math.max(0.1, uBottom);
  const uSq = u * u;

  const uFull = Math.sqrt((support === 'string' ? 5 : 4) * G * rad);
  const uHalf = Math.sqrt(2 * G * rad);

  let outcome: 'complete' | 'oscillate' | 'slack' = 'complete';
  let maxThetaDeg = 180;
  let slackThetaDeg: number | null = null;
  let slackSpeed = 0;

  if (u < uFull - 1e-9) {
    if (u <= uHalf + 1e-9) {
      outcome = 'oscillate';
      const cosMax = Math.max(-1, Math.min(1, 1 - uSq / (2 * G * rad)));
      maxThetaDeg = rad2deg(Math.acos(cosMax));
    } else if (support === 'string') {
      outcome = 'slack';
      const cosSlack = Math.max(-1, Math.min(0, (2 * G * rad - uSq) / (3 * G * rad)));
      slackThetaDeg = rad2deg(Math.acos(cosSlack));
      maxThetaDeg = slackThetaDeg;
      slackSpeed = Math.sqrt(Math.max(0, -G * rad * cosSlack));
    } else {
      outcome = 'oscillate';
      const cosMax = Math.max(-1, Math.min(1, 1 - uSq / (2 * G * rad)));
      maxThetaDeg = rad2deg(Math.acos(cosMax));
    }
  }

  const clampedTheta = outcome === 'complete'
    ? ((thetaDeg % 360) + 360) % 360
    : Math.max(-maxThetaDeg, Math.min(maxThetaDeg, thetaDeg));
  const th = deg2rad(clampedTheta);
  const vSq = Math.max(0, uSq - 2 * G * rad * (1 - Math.cos(th)));
  const speed = Math.sqrt(vSq);
  const tensionSigned = mass * (vSq / rad + G * Math.cos(th)); // negative means outward thrust on light rod!
  const tensionMinTop = mass * (uSq / rad - 5 * G);

  return {
    mass, rad, u, support,
    uFull, uHalf, outcome, maxThetaDeg, slackThetaDeg, slackSpeed,
    thetaUsedDeg: clampedTheta, speed, tensionSigned, tensionMinTop,
  };
}

/* ---------- M3: Elastic Strings, Springs & SHM ---------- */

export interface ElasticInput {
  kind: 'spring' | 'string';
  mass: number;
  naturalLength: number;
  modulus: number;
  startExt: number;
}

export function solveElasticShm(inp: ElasticInput) {
  const m = Math.max(0.2, inp.mass);
  const l = Math.max(0.3, inp.naturalLength);
  const lam = Math.max(1, inp.modulus);
  const x0 = Math.max(0, inp.startExt);

  const k = lam / l;
  const eqExt = (m * G) / k;
  const y0 = x0 - eqExt; // initial displacement below equilibrium (+ is downward)
  const amplitude = Math.abs(y0);
  const omega = Math.sqrt(k / m);
  const periodShm = (2 * Math.PI) / omega;
  const vMax = amplitude * omega;
  const aMax = amplitude * omega * omega;

  const goesSlack = inp.kind === 'string' && y0 > eqExt + 1e-6 && amplitude > eqExt + 1e-6;
  let thetaSlack = Math.PI;
  let tTaut = periodShm;
  let tFlight = 0;
  let totalPeriod = periodShm;
  let vSlack = 0;
  let hAboveO = 0;

  if (goesSlack) {
    thetaSlack = Math.acos(-eqExt / amplitude); // in (pi/2, pi)
    const tToSlack = thetaSlack / omega;
    vSlack = omega * Math.sqrt(Math.max(0, amplitude * amplitude - eqExt * eqExt));
    tFlight = (2 * vSlack) / G;
    hAboveO = (vSlack * vSlack) / (2 * G);
    tTaut = 2 * tToSlack;
    totalPeriod = tTaut + tFlight;
  }

  // Reference datum at the lowest point extMax = eqExt + amplitude so GPE >= 0 everywhere
  const extLow = eqExt + amplitude;
  const totalEnergy = (inp.kind === 'spring' || extLow >= 0 ? 0.5 * k * extLow * extLow : 0);

  return {
    kind: inp.kind,
    m, l, lam, x0, k, eqExt, y0, amplitude, omega,
    periodShm, vMax, aMax,
    goesSlack, thetaSlack, tTaut, tFlight, totalPeriod, vSlack, hAboveO,
    extLow, totalEnergy,
  };
}

export function elasticStateAt(sol: ReturnType<typeof solveElasticShm>, timeSec: number) {
  const period = sol.totalPeriod;
  const t = ((timeSec % period) + period) % period;

  if (!sol.goesSlack) {
    const y = sol.y0 * Math.cos(sol.omega * t); // below equilibrium
    const vDown = -sol.y0 * sol.omega * Math.sin(sol.omega * t);
    const aDown = -sol.omega * sol.omega * y;
    const ext = sol.eqExt + y;
    const isSlack = sol.kind === 'string' && ext <= 0;
    const tension = isSlack ? 0 : sol.k * ext; // signed (+ pulls up when ext > 0, pushes down if compressed spring ext < 0)
    const ke = 0.5 * sol.m * vDown * vDown;
    const epe = isSlack ? 0 : 0.5 * sol.k * ext * ext;
    const gpe = sol.m * G * (sol.extLow - ext);
    return { t, ext, y, vDown, aDown, tension, isSlack, ke, epe, gpe };
  }

  // Piecewise exact motion starting from lowest point y = +A
  const tToSlack = sol.thetaSlack / sol.omega;
  if (t <= tToSlack) {
    const y = sol.amplitude * Math.cos(sol.omega * t);
    const vDown = -sol.amplitude * sol.omega * Math.sin(sol.omega * t);
    const aDown = -sol.omega * sol.omega * y;
    const ext = sol.eqExt + y;
    return {
      t, ext, y, vDown, aDown,
      tension: sol.k * ext,
      isSlack: false,
      ke: 0.5 * sol.m * vDown * vDown,
      epe: 0.5 * sol.k * ext * ext,
      gpe: sol.m * G * (sol.extLow - ext),
    };
  }
  if (t <= tToSlack + sol.tFlight) {
    const tau = t - tToSlack;
    const hAbove = sol.vSlack * tau - 0.5 * G * tau * tau;
    const ext = -hAbove;
    const y = ext - sol.eqExt;
    const vDown = -(sol.vSlack - G * tau);
    return {
      t, ext, y, vDown, aDown: G,
      tension: 0,
      isSlack: true,
      ke: 0.5 * sol.m * vDown * vDown,
      epe: 0,
      gpe: sol.m * G * (sol.extLow - ext),
    };
  }
  const tau2 = t - tToSlack - sol.tFlight;
  const phase = 2 * Math.PI - sol.thetaSlack + sol.omega * tau2;
  const y = sol.amplitude * Math.cos(phase);
  const vDown = -sol.amplitude * sol.omega * Math.sin(phase);
  const aDown = -sol.omega * sol.omega * y;
  const ext = sol.eqExt + y;
  return {
    t, ext, y, vDown, aDown,
    tension: sol.k * ext,
    isSlack: false,
    ke: 0.5 * sol.m * vDown * vDown,
    epe: 0.5 * sol.k * ext * ext,
    gpe: sol.m * G * (sol.extLow - ext),
  };
}
