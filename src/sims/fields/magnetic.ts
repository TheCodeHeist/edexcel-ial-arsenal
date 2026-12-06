/* Fields Lab: Magnetic fields, interactive bar-magnet superposition, Fleming's Left-Hand Rule & F = BIL sin θ (WPH14). */

export type MagMode = 'sandbox' | 'motor' | 'wire' | 'solenoid';

export interface BarMagnet {
  id: number;
  x: number;       // world units (-5 .. 5)
  y: number;       // world units (-3.1 .. 3.1)
  angle: number;   // radians; 0 = N on right (+x), S on left (-x)
  strength: number; // relative strength (0.5 .. 2.0)
}

export type MagPresetId = 'single' | 'attract' | 'repel' | 'unequal' | 'uniform';

export interface MagPreset {
  id: MagPresetId;
  name: string;
  note: string;
  magnets: Omit<BarMagnet, 'id'>[];
  probe: [number, number];
}

export const MAG_HALF_LEN = 0.85;
export const MAG_HALF_W = 0.27;
const POLE_OFFSET = MAG_HALF_LEN * 0.78;

export const MAG_PRESETS: MagPreset[] = [
  {
    id: 'single',
    name: 'Single bar magnet',
    note: 'Field lines emerge from the North pole and curve back into the South pole. They are closest (strongest B) near the poles.',
    magnets: [{ x: 0, y: 0, angle: 0, strength: 1 }],
    probe: [0, 1.35],
  },
  {
    id: 'attract',
    name: 'Attracting (N–S)',
    note: 'Opposite poles face each other: field lines bridge directly from N to S, creating a strong, nearly uniform field in the gap.',
    magnets: [
      { x: -1.75, y: 0, angle: 0, strength: 1 },
      { x: 1.75, y: 0, angle: 0, strength: 1 },
    ],
    probe: [0, 0],
  },
  {
    id: 'repel',
    name: 'Repelling (N–N)',
    note: 'Like poles face each other: field lines bend sharply away and never cross, forming a neutral point (B = 0) right between them.',
    magnets: [
      { x: -1.75, y: 0, angle: 0, strength: 1 },
      { x: 1.75, y: 0, angle: Math.PI, strength: 1 },
    ],
    probe: [0, 0],
  },
  {
    id: 'unequal',
    name: 'Unequal N–N',
    note: 'When one magnet is stronger than the other, the neutral point (B = 0) shifts closer to the weaker magnet.',
    magnets: [
      { x: -1.8, y: 0, angle: 0, strength: 1.8 },
      { x: 1.8, y: 0, angle: Math.PI, strength: 0.7 },
    ],
    probe: [0.35, 0],
  },
  {
    id: 'uniform',
    name: 'Parallel gap',
    note: 'Two side-by-side magnets with aligned poles create a wide uniform region between their facing faces.',
    magnets: [
      { x: 0, y: 1.2, angle: 0, strength: 1 },
      { x: 0, y: -1.2, angle: 0, strength: 1 },
    ],
    probe: [0, 0],
  },
];

export function magnetPoles(m: BarMagnet) {
  const c = Math.cos(m.angle), s = Math.sin(m.angle);
  return {
    nx: m.x + POLE_OFFSET * c,
    ny: m.y + POLE_OFFSET * s,
    sx: m.x - POLE_OFFSET * c,
    sy: m.y - POLE_OFFSET * s,
  };
}

export function insideMagnet(m: BarMagnet, x: number, y: number, pad = 0): boolean {
  const dx = x - m.x, dy = y - m.y;
  const c = Math.cos(-m.angle), s = Math.sin(-m.angle);
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= MAG_HALF_LEN + pad && Math.abs(ly) <= MAG_HALF_W + pad;
}

/** Superposition of 2D bar-magnet pole fields at (x, y). Scaled to mT-like units (~10–80 mT near poles). */
export function evalMagField(magnets: BarMagnet[], x: number, y: number): { bx: number; by: number; bMag: number; inside: boolean } {
  let bx = 0, by = 0, inside = false;
  const eps2 = 0.045;
  const SCALE = 22; // gives ~15–60 mT near poles, < 1 mT at neutral points
  for (const m of magnets) {
    if (insideMagnet(m, x, y, -0.02)) inside = true;
    const { nx, ny, sx, sy } = magnetPoles(m);
    const k = SCALE * m.strength;
    const dnx = x - nx, dny = y - ny;
    const rn3 = Math.pow(dnx * dnx + dny * dny + eps2, 1.5);
    const dsx = x - sx, dsy = y - sy;
    const rs3 = Math.pow(dsx * dsx + dsy * dsy + eps2, 1.5);
    bx += k * (dnx / rn3 - dsx / rs3);
    by += k * (dny / rn3 - dsy / rs3);
  }
  return { bx, by, bMag: Math.hypot(bx, by), inside };
}

export function motorForce(B: number, I: number, L: number, deg: number): number {
  return B * I * L * Math.sin((deg * Math.PI) / 180);
}

export const MAG_FACTS: Record<MagMode, string[]> = {
  sandbox: [
    'Magnetic field lines always run from North to South outside a magnet and form closed loops (never crossing each other).',
    'Closer field lines indicate a stronger magnetic flux density B.',
    'Opposite poles (N–S) attract with dense lines bridging the gap; like poles (N–N or S–S) repel and create a neutral point where B = 0.',
    'A plotting compass always aligns tangent to the field line, with its red North tip pointing in the direction of B.',
  ],
  motor: [
    'F = BIL sin θ, where θ is the angle between the current direction and the magnetic field lines.',
    'Maximum force (F = BIL) occurs when the wire is perpendicular to the field (θ = 90°); F = 0 when parallel (θ = 0°).',
    'Fleming’s Left-Hand Rule: First finger = Field (N → S), seCond finger = Conventional current (+ → −), thuMb = Motion / Force.',
    '1 Tesla (T) is the flux density that produces a force of 1 N on a 1 m wire carrying 1 A perpendicular to the field.',
  ],
  wire: [
    'Right-hand grip rule: thumb along conventional current I → curled fingers show circular magnetic field lines.',
    'Field lines are concentric circles centred on the wire, becoming more widely spaced (weaker B) further from the wire.',
    'Reversing the current reverses the direction of the circular magnetic field.',
  ],
  solenoid: [
    'Inside a long solenoid, the magnetic field is strong and UNIFORM (parallel, equally spaced lines).',
    'Outside, the field shape is identical to a bar magnet (N pole where field lines emerge).',
    'Increasing current I, number of turns per unit length n, or adding a soft iron core strengthens B.',
  ],
};
