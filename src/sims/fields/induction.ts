/* Fields Lab: Electromagnetic induction — Faraday's law, Lenz's law, eddy-current braking & AC generator (WPH14). */

export type IndMode = 'magnet' | 'eddy' | 'generator';

/** For a rotating AC generator coil: flux linkage NΦ(θ) = BAN cos(θ) and emf ε(θ) = BANω sin(θ). */
export function genState(B: number, A: number, N: number, freq: number, phase: number) {
  const omega = 2 * Math.PI * freq;
  const theta = phase;
  const fluxLink = B * A * N * Math.cos(theta);
  const emf = B * A * N * omega * Math.sin(theta);
  const peakEmf = B * A * N * omega;
  return { theta, fluxLink, emf, peakEmf };
}

/** Flux linkage NΦ(x) and induced e.m.f. ε = −d(NΦ)/dt for a bar magnet at position x (coil at x = 0) moving at velocity v.
 *  polarity = +1 means N pole faces right (+x); -1 means S pole faces right (+x). */
export function magnetFluxEmf(x: number, v: number, N: number, polarity: 1 | -1) {
  const k = 1.65; // spatial width of coil coupling
  const phi0 = 0.0032; // Wb per turn at centre
  const gauss = Math.exp(-k * x * x);
  const fluxLink = polarity * N * phi0 * gauss;
  // d(NΦ)/dx = polarity * N * phi0 * (-2 k x) * gauss
  const dFluxDx = fluxLink * (-2 * k * x);
  const emf = -dFluxDx * v;
  return { fluxLink, emf };
}

/** Legacy helper kept for Kernel compatibility. */
export function magnetState(N: number, freq: number, phase: number) {
  const omega = 2 * Math.PI * freq;
  const x = Math.cos(phase);
  const dxdt = -omega * Math.sin(phase);
  const { fluxLink, emf } = magnetFluxEmf(x, dxdt, N, 1);
  return { x, fluxLink, emf };
}

export const IND_FACTS: Record<IndMode, string[]> = {
  magnet: [
    'Faraday’s law: the magnitude of the induced e.m.f. is proportional to the rate of change of magnetic flux linkage (ε = −d(NΦ)/dt).',
    'Lenz’s law: the direction of the induced current opposes the change in flux that produced it — required by conservation of energy.',
    'Pushing a North pole into a coil induces a North pole on the near end to repel it; pulling it out induces a South pole to attract it back.',
    'If the magnet stops moving inside the coil, flux is maximum but dΦ/dt = 0 → induced e.m.f. is ZERO.',
  ],
  eddy: [
    'A magnet falling through a conducting tube changes the magnetic flux through the tube walls, inducing circular eddy currents.',
    'By Lenz’s law, the eddy currents ahead of the magnet repel it and those behind attract it, creating an upward braking force F ∝ σ v.',
    'Copper has higher electrical conductivity σ than aluminium, so larger eddy currents flow and the magnet reaches a lower terminal velocity.',
    'Energy is conserved: lost gravitational potential energy is converted into electrical energy and then thermal energy (I²R heating) in the tube.',
  ],
  generator: [
    'Magnetic flux linkage NΦ = BAN cos θ, where θ is the angle between the magnetic field and the normal to the coil.',
    'Induced e.m.f. ε = BANω sin(ωt) is 90° out of phase with flux linkage.',
    'Peak e.m.f. ε₀ = BANω occurs when the coil plane is PARALLEL to B (θ = 90°): flux is zero, but the sides cut field lines fastest.',
    'Doubling frequency f doubles BOTH the frequency AND the peak e.m.f. (since ω = 2πf).',
  ],
};
