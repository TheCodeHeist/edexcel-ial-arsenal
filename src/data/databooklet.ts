/* The Physics, Chemistry and Biology side of the Formula & Data Booklet (the Maths side is mathsbooklet.ts).
   What a student is given is copied from Pearson, in its order and wording, and every part says which papers it comes
   with, because Exam Mode hides the rest. Sources:
   - Physics: the "List of data, formulae and relationships" at the back of each paper (read from the June 2026 papers;
     which constants each unit prints was checked against all 149 papers in the library, 2019–2026), and Appendices 7
     and 8 of the specification (Issue 3). Four WPH11 papers and four of WPH12/13 from 2021–22 printed every constant;
     no other series has.
   - Chemistry: the IAL Chemistry Data Booklet (XCH11/YCH11, Issue 1, March 2019), for Units 2, 4 and 5 only, and the
     Periodic Table on the back cover of every paper.
   - Not given: the specifications' own words on what must be known. Physics' says nothing has to be memorised. */

/** LaTeX source, written with String.raw so backslashes stay literal. */
const t = String.raw;

export interface ConstantItem {
  name: string;
  sym: string;
  val: string;
  unit: string;
  note?: string;
  /** The papers that print it. Empty: none does. */
  given: readonly string[];
}

export interface BookRow {
  label: string;
  /** Plain text, for search and before KaTeX loads. */
  eq: string;
  /** KaTeX pieces, one to a line as printed. Left out for plain data (a wavenumber, a voltage). */
  tex?: string[];
  /** KaTeX for the label itself, when it is maths. */
  ltex?: string;
  note?: string;
}
export interface BookGroup { title?: string; rows: BookRow[] }

const PHYS = ['WPH11', 'WPH12', 'WPH13', 'WPH14', 'WPH15', 'WPH16'] as const;
const FROM2 = PHYS.slice(1), FROM4 = PHYS.slice(3), FROM5 = PHYS.slice(4);
export const PHYS_PAPERS: readonly string[] = PHYS;
export const CHEM_PAPERS: readonly string[] = ['WCH11', 'WCH12', 'WCH13', 'WCH14', 'WCH15', 'WCH16'];
export const BIO_PAPERS: readonly string[] = ['WBI11', 'WBI12', 'WBI13', 'WBI14', 'WBI15', 'WBI16'];
/** The units the Chemistry Data Booklet is handed out in. The others get the Periodic Table alone. */
export const CHEM_BOOKLET_PAPERS: readonly string[] = ['WCH12', 'WCH14', 'WCH15'];
export const CHEM_BOOKLET_URL =
  'https://pmt.physicsandmathstutor.com/download/Chemistry/A-level/Past-Papers/Edexcel-IAL/2018-spec/Unit-3/Data-Booklet/Data%20Booklet.pdf';

/* ---------- Physics: as printed ---------- */

export const PHYS_CONSTANTS: ConstantItem[] = [
  { name: 'Acceleration of free fall', sym: 'g', val: '9.81', unit: 'm s⁻²', note: 'close to Earth’s surface', given: PHYS },
  { name: 'Boltzmann constant', sym: 'k', val: '1.38 × 10⁻²³', unit: 'J K⁻¹', given: FROM4 },
  { name: 'Coulomb’s law constant', sym: '1/4πε₀', val: '8.99 × 10⁹', unit: 'N m² C⁻²', note: 'printed as k = 1/4πε₀', given: FROM4 },
  { name: 'Electron charge', sym: 'e', val: '−1.60 × 10⁻¹⁹', unit: 'C', given: FROM2 },
  { name: 'Electron mass', sym: 'mₑ', val: '9.11 × 10⁻³¹', unit: 'kg', given: FROM2 },
  { name: 'Electronvolt', sym: '1 eV', val: '1.60 × 10⁻¹⁹', unit: 'J', given: FROM2 },
  { name: 'Gravitational constant', sym: 'G', val: '6.67 × 10⁻¹¹', unit: 'N m² kg⁻²', given: FROM4 },
  { name: 'Gravitational field strength', sym: 'g', val: '9.81', unit: 'N kg⁻¹', note: 'close to Earth’s surface', given: PHYS },
  { name: 'Permittivity of free space', sym: 'ε₀', val: '8.85 × 10⁻¹²', unit: 'F m⁻¹', given: FROM4 },
  { name: 'Planck constant', sym: 'h', val: '6.63 × 10⁻³⁴', unit: 'J s', given: FROM2 },
  { name: 'Proton mass', sym: 'mₚ', val: '1.67 × 10⁻²⁷', unit: 'kg', given: FROM4 },
  { name: 'Speed of light in a vacuum', sym: 'c', val: '3.00 × 10⁸', unit: 'm s⁻¹', given: FROM2 },
  { name: 'Stefan–Boltzmann constant', sym: 'σ', val: '5.67 × 10⁻⁸', unit: 'W m⁻² K⁻⁴', given: FROM4 },
  { name: 'Unified atomic mass unit', sym: 'u', val: '1.66 × 10⁻²⁷', unit: 'kg', given: FROM4 },
];

export interface PhysUnit { unit: string; code: string; title: string; given: readonly string[]; groups: BookGroup[] }

/** One printed entry: its name, then each line as [plain text, KaTeX]. */
const row = (label: string, ...lines: [string, string][]): BookRow =>
  ({ label, eq: lines.map((l) => l[0]).join('  ·  '), tex: lines.map((l) => l[1]) });

export const PHYS_EQNS: PhysUnit[] = [
  { unit: '1', code: 'WPH11', title: 'Mechanics and Materials', given: PHYS, groups: [
    { title: 'Mechanics', rows: [
      row('Kinematic equations of motion', ['s = (u + v)t / 2', t`s = \frac{(u+v)t}{2}`], ['v = u + at', t`v = u + at`], ['s = ut + ½at²', t`s = ut + \tfrac12 at^2`], ['v² = u² + 2as', t`v^2 = u^2 + 2as`]),
      row('Forces', ['ΣF = ma', t`\Sigma F = ma`], ['g = F/m', t`g = \frac{F}{m}`], ['W = mg', t`W = mg`]),
      row('Momentum', ['p = mv', t`p = mv`]),
      row('Moment of force', ['moment = Fx', t`\text{moment} = Fx`]),
      row('Work and energy', ['ΔW = FΔs', t`\Delta W = F\Delta s`], ['Eₖ = ½mv²', t`E_\text{k} = \tfrac12 mv^2`], ['ΔE_grav = mgΔh', t`\Delta E_\text{grav} = mg\Delta h`]),
      row('Power', ['P = E/t', t`P = \frac{E}{t}`], ['P = W/t', t`P = \frac{W}{t}`]),
      row('Efficiency', ['efficiency = useful energy output / total energy input', t`\text{efficiency} = \frac{\text{useful energy output}}{\text{total energy input}}`], ['efficiency = useful power output / total power input', t`\text{efficiency} = \frac{\text{useful power output}}{\text{total power input}}`]),
    ] },
    { title: 'Materials', rows: [
      row('Density', ['ρ = m/V', t`\rho = \frac{m}{V}`]),
      row('Stokes’ law', ['F = 6πηrv', t`F = 6\pi\eta rv`]),
      row('Hooke’s law', ['ΔF = kΔx', t`\Delta F = k\Delta x`]),
      row('Elastic strain energy', ['ΔEₑₗ = ½FΔx', t`\Delta E_\text{el} = \tfrac12 F\Delta x`]),
      row('Young modulus', ['E = σ/ε', t`E = \frac{\sigma}{\varepsilon}\ \text{where}`], ['Stress σ = F/A', t`\text{Stress } \sigma = \frac{F}{A}`], ['Strain ε = Δx/x', t`\text{Strain } \varepsilon = \frac{\Delta x}{x}`]),
    ] },
  ] },
  { unit: '2', code: 'WPH12', title: 'Waves and Electricity', given: FROM2, groups: [
    { title: 'Waves', rows: [
      row('Wave speed', ['v = fλ', t`v = f\lambda`]),
      row('Speed of a transverse wave on a string', ['v = √(T/μ)', t`v = \sqrt{\frac{T}{\mu}}`]),
      row('Intensity of radiation', ['I = P/A', t`I = \frac{P}{A}`]),
      row('Refractive index', ['n₁ sin θ₁ = n₂ sin θ₂', t`n_1\sin\theta_1 = n_2\sin\theta_2`], ['n = c/v', t`n = \frac{c}{v}`]),
      row('Critical angle', ['sin C = 1/n', t`\sin C = \frac{1}{n}`]),
      row('Diffraction grating', ['nλ = d sin θ', t`n\lambda = d\sin\theta`]),
    ] },
    { title: 'Electricity', rows: [
      row('Potential difference', ['V = W/Q', t`V = \frac{W}{Q}`]),
      row('Resistance', ['R = V/I', t`R = \frac{V}{I}`]),
      row('Electrical power, energy', ['P = VI', t`P = VI`], ['P = I²R', t`P = I^2R`], ['P = V²/R', t`P = \frac{V^2}{R}`], ['W = VIt', t`W = VIt`]),
      row('Resistivity', ['R = ρl/A', t`R = \frac{\rho l}{A}`]),
      row('Current', ['I = ΔQ/Δt', t`I = \frac{\Delta Q}{\Delta t}`], ['I = nqvA', t`I = nqvA`]),
      row('Resistors in series', ['R = R₁ + R₂ + R₃', t`R = R_1 + R_2 + R_3`]),
      row('Resistors in parallel', ['1/R = 1/R₁ + 1/R₂ + 1/R₃', t`\frac{1}{R} = \frac{1}{R_1} + \frac{1}{R_2} + \frac{1}{R_3}`]),
    ] },
    { title: 'Particle nature of light', rows: [
      row('Photon model', ['E = hf', t`E = hf`]),
      row('Einstein’s photoelectric equation', ['hf = φ + ½mv²ₘₐₓ', t`hf = \phi + \tfrac12 mv_\text{max}^2`]),
      row('de Broglie wavelength', ['λ = h/p', t`\lambda = \frac{h}{p}`]),
    ] },
  ] },
  { unit: '4', code: 'WPH14', title: 'Further Mechanics, Fields and Particles', given: FROM4, groups: [
    { title: 'Further mechanics', rows: [
      row('Impulse', ['FΔt = Δp', t`F\Delta t = \Delta p`]),
      row('Kinetic energy of a non-relativistic particle', ['Eₖ = p²/2m', t`E_\text{k} = \frac{p^2}{2m}`]),
      row('Motion in a circle', ['v = ωr', t`v = \omega r`], ['T = 2π/ω', t`T = \frac{2\pi}{\omega}`], ['a = v²/r', t`a = \frac{v^2}{r}`], ['a = rω²', t`a = r\omega^2`]),
      row('Centripetal force', ['F = ma = mv²/r', t`F = ma = \frac{mv^2}{r}`], ['F = mrω²', t`F = mr\omega^2`]),
    ] },
    { title: 'Electric and magnetic fields', rows: [
      row('Electric field', ['E = F/Q', t`E = \frac{F}{Q}`]),
      row('Coulomb’s law', ['F = Q₁Q₂/4πε₀r²', t`F = \frac{Q_1Q_2}{4\pi\varepsilon_0 r^2}`], ['E = Q/4πε₀r²', t`E = \frac{Q}{4\pi\varepsilon_0 r^2}`], ['E = V/d', t`E = \frac{V}{d}`]),
      row('Electrical potential', ['V = Q/4πε₀r', t`V = \frac{Q}{4\pi\varepsilon_0 r}`]),
      row('Capacitance', ['C = Q/V', t`C = \frac{Q}{V}`]),
      row('Energy stored in capacitor', ['W = ½QV', t`W = \tfrac12 QV`], ['W = ½CV²', t`W = \tfrac12 CV^2`], ['W = ½Q²/C', t`W = \tfrac12\frac{Q^2}{C}`]),
      row('Capacitor discharge', ['Q = Q₀e^(−t/RC)', t`Q = Q_0\text{e}^{-t/RC}`]),
      row('Resistor-capacitor discharge', ['I = I₀e^(−t/RC)', t`I = I_0\text{e}^{-t/RC}`], ['V = V₀e^(−t/RC)', t`V = V_0\text{e}^{-t/RC}`], ['ln Q = ln Q₀ − t/RC', t`\ln Q = \ln Q_0 - \frac{t}{RC}`], ['ln I = ln I₀ − t/RC', t`\ln I = \ln I_0 - \frac{t}{RC}`], ['ln V = ln V₀ − t/RC', t`\ln V = \ln V_0 - \frac{t}{RC}`]),
      row('In a magnetic field', ['F = Bqv sin θ', t`F = Bqv\sin\theta`], ['F = BIl sin θ', t`F = BIl\sin\theta`]),
      row('Faraday’s and Lenz’s laws', ['ℰ = −d(Nφ)/dt', t`\mathscr{E} = \frac{-\text{d}(N\phi)}{\text{d}t}`]),
    ] },
    { title: 'Nuclear and particle physics', rows: [
      row('In a magnetic field', ['r = p/BQ', t`r = \frac{p}{BQ}`]),
      row('Mass-energy', ['ΔE = c²Δm', t`\Delta E = c^2\Delta m`]),
    ] },
  ] },
  { unit: '5', code: 'WPH15', title: 'Thermodynamics, Radiation, Oscillations and Cosmology', given: FROM5, groups: [
    { title: 'Thermodynamics', rows: [
      row('Heating', ['ΔE = mcΔθ', t`\Delta E = mc\Delta\theta`], ['ΔE = LΔm', t`\Delta E = L\Delta m`]),
      row('Ideal gas equation', ['pV = NkT', t`pV = NkT`]),
      row('Molecular kinetic theory', ['½m⟨c²⟩ = ³⁄₂kT', t`\tfrac12 m\langle c^2\rangle = \tfrac32 kT`]),
    ] },
    { title: 'Nuclear decay', rows: [
      row('Mass-energy', ['ΔE = c²Δm', t`\Delta E = c^2\Delta m`]),
      row('Radioactive decay', ['A = λN', t`A = \lambda N`], ['dN/dt = −λN', t`\frac{\text{d}N}{\text{d}t} = -\lambda N`], ['λ = ln 2 / t½', t`\lambda = \frac{\ln 2}{t_{1/2}}`], ['N = N₀e^(−λt)', t`N = N_0\text{e}^{-\lambda t}`], ['A = A₀e^(−λt)', t`A = A_0\text{e}^{-\lambda t}`]),
    ] },
    { title: 'Oscillations', rows: [
      row('Simple harmonic motion', ['F = −kx', t`F = -kx`], ['a = −ω²x', t`a = -\omega^2x`], ['x = A cos ωt', t`x = A\cos\omega t`], ['v = −Aω sin ωt', t`v = -A\omega\sin\omega t`], ['a = −Aω² cos ωt', t`a = -A\omega^2\cos\omega t`], ['T = 1/f = 2π/ω', t`T = \frac{1}{f} = \frac{2\pi}{\omega}`], ['ω = 2πf', t`\omega = 2\pi f`]),
      row('Simple harmonic oscillator', ['T = 2π√(m/k)', t`T = 2\pi\sqrt{\frac{m}{k}}`], ['T = 2π√(l/g)', t`T = 2\pi\sqrt{\frac{l}{g}}`]),
    ] },
    { title: 'Astrophysics and cosmology', rows: [
      row('Gravitational field strength', ['g = F/m', t`g = \frac{F}{m}`]),
      row('Gravitational force', ['F = Gm₁m₂/r²', t`F = \frac{Gm_1m_2}{r^2}`]),
      row('Gravitational field', ['g = Gm/r²', t`g = \frac{Gm}{r^2}`]),
      row('Gravitational potential', ['V_grav = −Gm/r', t`V_\text{grav} = \frac{-Gm}{r}`]),
      row('Stefan–Boltzmann law', ['L = σAT⁴', t`L = \sigma AT^4`]),
      row('Wien’s law', ['λₘₐₓT = 2.898 × 10⁻³ m K', t`\lambda_\text{max}T = 2.898\times10^{-3}\ \text{m K}`]),
      row('Intensity of radiation', ['I = L/4πd²', t`I = \frac{L}{4\pi d^2}`]),
      row('Redshift of electromagnetic radiation', ['z = Δλ/λ ≈ Δf/f ≈ v/c', t`z = \frac{\Delta\lambda}{\lambda} \approx \frac{\Delta f}{f} \approx \frac{v}{c}`]),
      row('Cosmological expansion', ['v = H₀d', t`v = H_0d`]),
    ] },
  ] },
];

/** Forms that aren't printed: each follows from the list or from a specification point. */
export const PHYS_EXTRA: BookGroup[] = [
  { title: 'Unit 1', rows: [
    row('Work at an angle to the force', ['ΔW = FΔs cos θ', t`\Delta W = F\Delta s\cos\theta`]),
    row('Power of a moving force', ['P = Fv', t`P = Fv`]),
    row('Upthrust = weight of fluid displaced', ['U = ρVg', t`U = \rho Vg`]),
    row('Young modulus in one line', ['E = Fx / AΔx', t`E = \frac{Fx}{A\Delta x}`]),
  ] },
  { title: 'Unit 2', rows: [
    row('Photon energy from wavelength', ['E = hc/λ', t`E = \frac{hc}{\lambda}`]),
    row('de Broglie, with the speed', ['λ = h/mv', t`\lambda = \frac{h}{mv}`]),
    row('E.m.f. and internal resistance', ['ε = V + Ir = I(R + r)', t`\mathscr{E} = V + Ir = I(R + r)`]),
  ] },
  { title: 'Unit 4', rows: [
    row('Magnetic flux (field at right angles)', ['φ = BA', t`\phi = BA`]),
    row('Newton’s second law, from momentum', ['F = Δp/Δt', t`F = \frac{\Delta p}{\Delta t}`]),
  ] },
  { title: 'Unit 5', rows: [
    row('Decay as a straight line', ['ln N = ln N₀ − λt', t`\ln N = \ln N_0 - \lambda t`]),
    row('Luminosity of a spherical star', ['L = 4πr²σT⁴', t`L = 4\pi r^2\sigma T^4`]),
    row('Circular orbits', ['T² = 4π²r³/GM', t`T^2 = \frac{4\pi^2r^3}{GM}`]),
  ] },
];
export const PHYS_EXTRA_CONSTANTS: ConstantItem[] = [
  { name: 'Neutron mass', sym: 'mₙ', val: '1.675 × 10⁻²⁷', unit: 'kg', note: 'not in the specification: use the value in the question, often rounded or in u', given: [] },
  { name: 'Unified atomic mass unit, as energy', sym: '1 u', val: '931.5', unit: 'MeV/c²', note: 'not in the specification: a quick check on your answer', given: [] },
];

/* ---------- Chemistry: the Data Booklet ---------- */

export const CHEM_CONSTANTS: ConstantItem[] = [
  { name: 'Avogadro constant', sym: 'L', val: '6.02 × 10²³', unit: 'mol⁻¹', given: CHEM_BOOKLET_PAPERS },
  { name: 'Elementary charge', sym: 'e', val: '1.60 × 10⁻¹⁹', unit: 'C', given: CHEM_BOOKLET_PAPERS },
  { name: 'Gas constant', sym: 'R', val: '8.31', unit: 'J mol⁻¹ K⁻¹', given: CHEM_BOOKLET_PAPERS },
  { name: 'Molar volume of a gas at room temperature and pressure (r.t.p.)', sym: 'Vₘ', val: '24', unit: 'dm³ mol⁻¹', given: CHEM_BOOKLET_PAPERS },
  { name: 'Ionic product of water', sym: 'Kw', val: '1.00 × 10⁻¹⁴', unit: 'mol² dm⁻⁶', given: CHEM_BOOKLET_PAPERS },
];
export const CHEM_VOLUME = '1 dm³ = 1000 cm³ = 0.001 m³';
export const CHEM_EXTRA_CONSTANTS: ConstantItem[] = [
  { name: 'Specific heat capacity of water', sym: 'c', val: '4.18', unit: 'J g⁻¹ °C⁻¹', note: 'no need to learn it: use the value in the question, which can differ (4.2, or 3.7 for a solution)', given: [] },
  { name: 'Faraday constant', sym: 'F', val: '96 500', unit: 'C mol⁻¹', note: 'no need to learn it: the question gives it', given: [] },
];
/** Every constant, for search and the control centre's sums. The first with a letter is the one a sum uses. */
export const CONSTANTS: ConstantItem[] = [...PHYS_CONSTANTS, ...CHEM_CONSTANTS, ...PHYS_EXTRA_CONSTANTS, ...CHEM_EXTRA_CONSTANTS];

const plain = (label: string, eq: string): BookRow => ({ label, eq });

/** Infrared wavenumber ranges in cm⁻¹, high to low as the booklet prints them. */
export const CHEM_IR: BookGroup[] = [
  { title: 'C–H stretching vibrations', rows: [plain('Alkane', '2962–2853'), plain('Alkene', '3095–3010'), plain('Alkyne', '3300'), plain('Arene', '3030'), plain('Aldehyde', '2900–2820 and 2775–2700')] },
  { title: 'C–H bending vibrations', rows: [plain('Alkane', '1485–1365'), plain('Arene, 5 adjacent hydrogen atoms', '750 and 700'), plain('Arene, 4 adjacent hydrogen atoms', '750'), plain('Arene, 3 adjacent hydrogen atoms', '780'), plain('Arene, 2 adjacent hydrogen atoms', '830'), plain('Arene, 1 isolated hydrogen atom', '880')] },
  { title: 'N–H stretching vibrations', rows: [plain('Amine', '3500–3300'), plain('Amide', '3500–3140')] },
  { title: 'O–H stretching vibrations', rows: [plain('Alcohols and phenols', '3750–3200'), plain('Carboxylic acids', '3300–2500')] },
  { title: 'C=C stretching vibrations', rows: [plain('Isolated alkene', '1669–1645'), plain('Arene', '1600, 1580, 1500, 1450')] },
  { title: 'C=O stretching vibrations', rows: [plain('Aldehydes, saturated alkyl', '1740–1720'), plain('Ketones, alkyl', '1720–1700'), plain('Ketones, aryl', '1700–1680'), plain('Carboxylic acids, alkyl', '1725–1700'), plain('Carboxylic acids, aryl', '1700–1680'), plain('Carboxylic acid, anhydrides', '1850–1800 and 1790–1740'), plain('Acyl halides, chlorides', '1795'), plain('Acyl halides, bromides', '1810'), plain('Esters, saturated', '1750–1735'), plain('Amides', '1700–1630')] },
  { title: 'Triple bond stretching vibrations', rows: [plain('C≡N', '2260–2215'), plain('C≡C', '2260–2100')] },
];

/** Standard electrode potentials, numbered as in the booklet. */
export const CHEM_ELECTRODE: BookRow[] = ([
  ['Na⁺ + e⁻ ⇌ Na', '−2.71'], ['Mg²⁺ + 2e⁻ ⇌ Mg', '−2.37'], ['Al³⁺ + 3e⁻ ⇌ Al', '−1.66'], ['V²⁺ + 2e⁻ ⇌ V', '−1.18'],
  ['Zn²⁺ + 2e⁻ ⇌ Zn', '−0.76'], ['Cr³⁺ + 3e⁻ ⇌ Cr', '−0.74'], ['Fe²⁺ + 2e⁻ ⇌ Fe', '−0.44'], ['Cr³⁺ + e⁻ ⇌ Cr²⁺', '−0.41'],
  ['V³⁺ + e⁻ ⇌ V²⁺', '−0.26'], ['Ni²⁺ + 2e⁻ ⇌ Ni', '−0.25'], ['H⁺ + e⁻ ⇌ ½H₂', '0.00'], ['S₄O₆²⁻ + 2e⁻ ⇌ 2S₂O₃²⁻', '+0.09'],
  ['Cu²⁺ + e⁻ ⇌ Cu⁺', '+0.15'], ['Cu²⁺ + 2e⁻ ⇌ Cu', '+0.34'], ['VO²⁺ + 2H⁺ + e⁻ ⇌ V³⁺ + H₂O', '+0.34'], ['O₂ + 2H₂O + 4e⁻ ⇌ 4OH⁻', '+0.40'],
  ['S₂O₃²⁻ + 6H⁺ + 4e⁻ ⇌ 2S + 3H₂O', '+0.47'], ['Cu⁺ + e⁻ ⇌ Cu', '+0.52'], ['I₂ + 2e⁻ ⇌ 2I⁻', '+0.54'], ['O₂ + 2H⁺ + 2e⁻ ⇌ H₂O₂', '+0.68'],
  ['Fe³⁺ + e⁻ ⇌ Fe²⁺', '+0.77'], ['Ag⁺ + e⁻ ⇌ Ag', '+0.80'], ['NO₃⁻ + 2H⁺ + e⁻ ⇌ NO₂ + H₂O', '+0.80'], ['ClO⁻ + H₂O + 2e⁻ ⇌ Cl⁻ + 2OH⁻', '+0.89'],
  ['VO₂⁺ + 2H⁺ + e⁻ ⇌ VO²⁺ + H₂O', '+1.00'], ['Br₂ + 2e⁻ ⇌ 2Br⁻', '+1.09'], ['O₂ + 4H⁺ + 4e⁻ ⇌ 2H₂O', '+1.23'], ['Cr₂O₇²⁻ + 14H⁺ + 6e⁻ ⇌ 2Cr³⁺ + 7H₂O', '+1.33'],
  ['Cl₂ + 2e⁻ ⇌ 2Cl⁻', '+1.36'], ['MnO₄⁻ + 8H⁺ + 5e⁻ ⇌ Mn²⁺ + 4H₂O', '+1.51'], ['H₂O₂ + 2H⁺ + 2e⁻ ⇌ 2H₂O', '+1.77'],
] as const).map(([label, eq]) => ({ label, eq }));

export interface Indicator { name: string; pk: string; acid: string; range: string; alkaline: string }
export const CHEM_INDICATORS: Indicator[] = ([
  ['Thymol blue (acid)', '1.7', 'red', '1.2–2.8', 'yellow'], ['Screened methyl orange', '3.7', 'purple', '3.2–4.2', 'green'],
  ['Methyl orange', '3.7', 'red', '3.2–4.4', 'yellow'], ['Bromophenol blue', '4.0', 'yellow', '2.8–4.6', 'blue'],
  ['Bromocresol green', '4.7', 'yellow', '3.8–5.4', 'blue'], ['Methyl red', '5.1', 'red', '4.2–6.3', 'yellow'],
  ['Litmus', '', 'red', '5.0–8.0', 'blue'], ['Bromothymol blue', '7.0', 'yellow', '6.0–7.6', 'blue'],
  ['Phenol red', '7.9', 'yellow', '6.8–8.4', 'red'], ['Phenolphthalein (in ethanol)', '9.3', 'colourless', '8.2–10.0', 'red'],
] as const).map(([name, pk, acid, range, alkaline]) => ({ name, pk, acid, range, alkaline }));

/** The two NMR charts, traced from the booklet: boxes and labels sit where it prints them, in its own coordinates.
    *x* is bold (the atom that gives the signal). */
export interface NmrChart {
  nucleus: string; w: number; top: number; h: number; axisY: number; from: number; to: number;
  /** The scale: δ = 0 is at x = zero, and one ppm is `per` wide. */
  zero: number; per: number; ticks: number[]; dp: number;
  boxes: [x1: number, y1: number, x2: number, y2: number, ...lines: string[]][];
  points: [x: number, y: number, name: string, value?: string][];
}
export const CHEM_NMR: NmrChart[] = [
  { nucleus: '¹H', w: 1440, top: 75, h: 1080, axisY: 1065, from: 42, to: 1387, zero: 1360, per: 107.58, ticks: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0], dp: 1,
    boxes: [
      [1064, 141, 1201, 233, '*H*–C–C=C', 'alkenes', 'arenes'], [980, 334, 1095, 425, '*H*–C–N', 'amine', 'amide'],
      [412, 436, 810, 502, 'CON–*H*', 'amide'], [844, 436, 1027, 502, 'Ar–N–*H*', 'phenylamines'], [1064, 436, 1325, 502, 'C–N–*H*', 'amine'],
      [1064, 514, 1192, 689, '*H*–C–C=O', 'aldehyde', 'ketone', 'ester', 'amide', 'acid'],
      [64, 610, 284, 676, 'COO–*H*', 'carboxylic acid'], [551, 610, 942, 676, 'Ar–O–*H*', 'phenol'],
      [912, 705, 1053, 823, 'H–C–O–', 'alcohol', 'ether', 'ester'], [942, 834, 1158, 901, '–O–H', 'alcohol'],
      [284, 901, 392, 1029, 'O', '‖', '–C–*H*', 'aldehyde'], [466, 911, 662, 976, 'Ar–*H*', 'arene ring'], [687, 911, 882, 976, '*H*–C=C', 'alkene'],
      [912, 911, 1158, 1039, '*H*–C–halogen', 'halogenoalkane', 'R₂CHF>R₂CHCl>', 'R₂CHBr>R₂CHI'], [1179, 911, 1375, 1039, '*H*–C–C', 'alkane', 'R₃CH>R₂CH₂>', 'RCH₃'],
    ],
    points: [[982, 103, 'CH₃OH', '3.39'], [551, 256, 'benzene', '7.27'], [773, 256, 'ethene', '5.28'], [1166, 261, 'propanone', '2.10'], [1383, 754, 'TMS']] },
  { nucleus: '¹³C', w: 1440, top: 115, h: 480, axisY: 534, from: 36, to: 1401, zero: 1165, per: 5.018, ticks: [220, 200, 180, 160, 140, 120, 100, 80, 60, 40, 20, 0, -20, -40], dp: 0,
    boxes: [
      [47, 256, 189, 354, 'O', '‖', 'C–*C*–C'], [47, 366, 189, 464, 'O', '‖', 'C–*C*–H'], [238, 156, 336, 254, 'O', '‖', '–*C*–O'], [238, 268, 336, 366, 'O', '‖', '–*C*–N'],
      [451, 272, 577, 321, '*C*=C'], [352, 366, 616, 464, '*C*–C', 'Arene'], [858, 134, 985, 183, '*C*–N'], [883, 208, 1143, 256, '*C*–C'],
      [803, 307, 883, 355, '*C*–OH'], [803, 366, 1011, 464, '*C*–Cl', '*C*–Br'],
    ],
    points: [[1160, 306, 'TMS'], [1298, 443, 'CH₂O']] },
];

/** What the Chemistry specification expects a student to use but no paper supplies. Numbers are its points. */
export const CHEM_LEARN: BookGroup[] = [
  { title: 'Unit 1', rows: [
    row('Amount of substance', ['n = m/M', t`n = \frac{m}{M}`], ['n = cV (V in dm³)', t`n = cV\ (V\text{ in dm}^3)`]),
    { ...row('Ideal gas equation', ['pV = nRT', t`pV = nRT`]), note: 'p in Pa, V in m³, T in K · 1.8' },
    { ...row('Atom economy', ['molar mass of the desired product / sum of the molar masses of all products × 100%', t`\frac{\text{molar mass of the desired product}}{\text{sum of the molar masses of all products}}\times100\%`]), note: '1.9' },
    { ...row('Percentage yield', ['actual yield / theoretical yield × 100%', t`\frac{\text{actual yield}}{\text{theoretical yield}}\times100\%`]), note: '1.9' },
  ] },
  { title: 'Unit 2', rows: [
    { ...row('Energy transferred', ['q = mcΔT', t`q = mc\Delta T`]), note: 'the specification says “recalling” · 6.5' },
    row('Enthalpy change', ['ΔH = −q/n', t`\Delta H = -\frac{q}{n}`]),
    { ...row('Rate from a time', ['rate = 1/time', t`\text{rate} = \frac{1}{\text{time}}`]), note: '9.3' },
  ] },
  { title: 'Unit 4', rows: [
    { ...row('Rate equation', ['rate = k[A]ᵐ[B]ⁿ', t`\text{rate} = k[\text{A}]^m[\text{B}]^n`]), note: '11.1' },
    { ...row('Arrhenius equation', ['k = Ae^(−Eₐ/RT)', t`k = A\text{e}^{-E_\text{a}/RT}`], ['ln k = −Eₐ/RT + ln A', t`\ln k = -\frac{E_\text{a}}{RT} + \ln A`]), note: 'the question gives it if you need it · 11.10' },
    { ...row('Total entropy change', ['ΔS_total = ΔS_system + ΔS_surroundings', t`\Delta S_\text{total} = \Delta S_\text{system} + \Delta S_\text{surroundings}`]), note: '12.6' },
    { ...row('Entropy change of the surroundings', ['ΔS_surroundings = −ΔH/T', t`\Delta S_\text{surroundings} = \frac{-\Delta H}{T}`]), note: '12.8' },
    { ...row('Free energy', ['ΔG = ΔH − TΔS_system', t`\Delta G = \Delta H - T\Delta S_\text{system}`]), note: 'allowed, but never required · 12.9' },
    { ...row('Entropy and equilibrium', ['ΔS_total = R ln K', t`\Delta S_\text{total} = R\ln K`]), note: '13.8' },
    row('Partial pressure', ['p(A) = mole fraction of A × total pressure', t`p(\text{A}) = \text{mole fraction of A}\times\text{total pressure}`]),
    { ...row('pH', ['pH = −log₁₀[H⁺]', t`\text{pH} = -\log_{10}[\text{H}^+]`], ['[H⁺] = 10^(−pH)', t`[\text{H}^+] = 10^{-\text{pH}}`]), note: '14.4, 14.5' },
    { ...row('Weak acid', ['Kₐ = [H⁺][A⁻]/[HA]', t`K_\text{a} = \frac{[\text{H}^+][\text{A}^-]}{[\text{HA}]}`], ['pKₐ = −log₁₀Kₐ', t`\text{p}K_\text{a} = -\log_{10}K_\text{a}`]), note: '14.8, 14.12' },
    { ...row('Water', ['K_w = [H⁺][OH⁻]', t`K_\text{w} = [\text{H}^+][\text{OH}^-]`]), note: 'its value is in the booklet · 14.10' },
  ] },
  { title: 'Unit 5', rows: [
    { ...row('Standard e.m.f. of a cell', ['E°cell = E°(right-hand side) − E°(left-hand side)', t`E^\ominus_\text{cell} = E^\ominus_\text{right} - E^\ominus_\text{left}`]), note: '16.7' },
  ] },
  { title: 'Tests to know', rows: [
    plain('Flame colours', 'Li⁺ red · Na⁺ yellow · K⁺ lilac · Ca²⁺ brick-red · Sr²⁺ crimson · Ba²⁺ apple-green'),
    plain('Halides (AgNO₃ + HNO₃)', 'Cl⁻ white (dissolves in dilute NH₃) · Br⁻ cream (in concentrated NH₃) · I⁻ yellow (in neither)'),
    plain('Organic tests', 'C=C decolourises Br₂(aq) · CHO silver mirror with Tollens’, brick-red with Fehling’s · C=O orange precipitate with 2,4-DNPH'),
  ] },
];

/* ---------- Biology ---------- */

/** Biology has no booklet: its papers list only a calculator, a ruler and a pencil. These are the specification's. */
export const BIO_LEARN: BookGroup[] = [
  { title: 'Unit 2', rows: [
    { ...row('Magnification', ['magnification = size of image / size of real object', t`\text{magnification} = \frac{\text{size of image}}{\text{size of real object}}`]), note: '3.7' },
    { ...row('Heterozygosity index', ['number of heterozygotes / number of individuals in the population', t`\frac{\text{number of heterozygotes}}{\text{number of individuals in the population}}`]), note: '4.17' },
    { ...row('Index of diversity', ['D = N(N − 1) / Σn(n − 1)', t`D = \frac{N(N-1)}{\Sigma n(n-1)}`]), note: 'often printed in the question · 4.18' },
    { ...row('Hardy–Weinberg equation', ['p² + 2pq + q² = 1', t`p^2 + 2pq + q^2 = 1`], ['p + q = 1', t`p + q = 1`]), note: '4.20' },
  ] },
  { title: 'Unit 4', rows: [
    { ...row('Net primary productivity', ['NPP = GPP − R', t`\text{NPP} = \text{GPP} - R`]), note: '5.9' },
    { ...row('Efficiency of energy transfer', ['energy passed on / energy available × 100%', t`\frac{\text{energy passed on}}{\text{energy available}}\times100\%`]), note: '5.10' },
  ] },
  { title: 'Unit 5', rows: [
    { ...row('Respiratory quotient', ['RQ = CO₂ given out / O₂ taken in', t`\text{RQ} = \frac{\text{CO}_2\text{ given out}}{\text{O}_2\text{ taken in}}`]), note: '7.6' },
    { ...row('Cardiac output', ['cardiac output = stroke volume × heart rate', t`\text{cardiac output} = \text{stroke volume}\times\text{heart rate}`]), note: '7.13' },
  ] },
];

/* ---------- the Periodic Table ---------- */

export interface ElementItem {
  z: number;
  sym: string;
  name: string;
  /** Relative atomic mass as printed. In square brackets for an element with no stable isotope. */
  ar: string;
  /** Pauling electronegativity (Data Booklet, page 9), where it gives one. */
  en?: string;
  /** Where the printed table puts it: column 1–18; row 1–7 is the period, 8 the lanthanides, 9 the actinides. */
  col: number;
  row: number;
}

/* Each printed row, left to right: symbol, name, relative atomic mass and, after a slash, the electronegativity. */
const TABLE: [row: number, from: number, z: number, cells: string][] = [
  [1, 8, 1, 'H Hydrogen 1.0/2.1'], [1, 18, 2, 'He Helium 4.0'],
  [2, 1, 3, 'Li Lithium 6.9/1.0, Be Beryllium 9.0/1.5'],
  [2, 13, 5, 'B Boron 10.8/2.0, C Carbon 12.0/2.5, N Nitrogen 14.0/3.0, O Oxygen 16.0/3.5, F Fluorine 19.0/4.0, Ne Neon 20.2'],
  [3, 1, 11, 'Na Sodium 23.0/0.9, Mg Magnesium 24.3/1.2'],
  [3, 13, 13, 'Al Aluminium 27.0/1.5, Si Silicon 28.1/1.9, P Phosphorus 31.0/2.1, S Sulfur 32.1/2.5, Cl Chlorine 35.5/3.0, Ar Argon 39.9'],
  [4, 1, 19, 'K Potassium 39.1/0.8, Ca Calcium 40.1/1.0, Sc Scandium 45.0/1.3, Ti Titanium 47.9/1.5, V Vanadium 50.9/1.6, Cr Chromium 52.0/1.6, Mn Manganese 54.9/1.5, Fe Iron 55.8/1.8, Co Cobalt 58.9/1.8, Ni Nickel 58.7/1.8, Cu Copper 63.5/1.9, Zn Zinc 65.4/1.6, Ga Gallium 69.7/1.6, Ge Germanium 72.6/2.0, As Arsenic 74.9/2.0, Se Selenium 79.0/2.4, Br Bromine 79.9/2.8, Kr Krypton 83.8'],
  [5, 1, 37, 'Rb Rubidium 85.5/0.8, Sr Strontium 87.6/1.0, Y Yttrium 88.9/1.2, Zr Zirconium 91.2/1.3, Nb Niobium 92.9/1.6, Mo Molybdenum 95.9/2.1, Tc Technetium [98]/1.9, Ru Ruthenium 101.1/2.2, Rh Rhodium 102.9/2.2, Pd Palladium 106.4/2.2, Ag Silver 107.9/1.9, Cd Cadmium 112.4/1.6, In Indium 114.8/1.7, Sn Tin 118.7/1.9, Sb Antimony 121.8/1.9, Te Tellurium 127.6/2.1, I Iodine 126.9/2.5, Xe Xenon 131.3'],
  [6, 1, 55, 'Cs Caesium 132.9/0.7, Ba Barium 137.3/0.9, La Lanthanum 138.9/1.1'],
  [6, 4, 72, 'Hf Hafnium 178.5/1.3, Ta Tantalum 180.9/1.5, W Tungsten 183.8/2.3, Re Rhenium 186.2/1.9, Os Osmium 190.2/2.2, Ir Iridium 192.2/2.2, Pt Platinum 195.1/2.2, Au Gold 197.0/2.5, Hg Mercury 200.6/2.0, Tl Thallium 204.4/1.6, Pb Lead 207.2/1.8, Bi Bismuth 209.0/1.9, Po Polonium [209]/2.0, At Astatine [210]/2.2, Rn Radon [222]'],
  [7, 1, 87, 'Fr Francium [223], Ra Radium [226], Ac Actinium [227]'],
  [7, 4, 104, 'Rf Rutherfordium [261], Db Dubnium [262], Sg Seaborgium [266], Bh Bohrium [264], Hs Hassium [277], Mt Meitnerium [268], Ds Darmstadtium [271], Rg Roentgenium [272]'],
  [8, 4, 58, 'Ce Cerium 140, Pr Praseodymium 141, Nd Neodymium 144, Pm Promethium [147], Sm Samarium 150, Eu Europium 152, Gd Gadolinium 157, Tb Terbium 159, Dy Dysprosium 163, Ho Holmium 165, Er Erbium 167, Tm Thulium 169, Yb Ytterbium 173, Lu Lutetium 175'],
  [9, 4, 90, 'Th Thorium 232, Pa Protactinium [231], U Uranium 238, Np Neptunium [237], Pu Plutonium [242], Am Americium [243], Cm Curium [247], Bk Berkelium [245], Cf Californium [251], Es Einsteinium [254], Fm Fermium [253], Md Mendelevium [256], No Nobelium [254], Lr Lawrencium [257]'],
];

/** All 111 elements of Pearson's table, in proton-number order. It prints none after 111. */
export const ELEMENTS: ElementItem[] = TABLE.flatMap(([r, from, z, cells]) => cells.split(', ').map((c, i) => {
  const [sym, name, mass] = c.split(' ');
  const [ar, en] = mass.split('/');
  return { z: z + i, sym, name, ar, en, col: from + i, row: r };
})).sort((a, b) => a.z - b.z);
