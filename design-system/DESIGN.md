# Edexcel IAL Visual Playground

The shared look of every Edexcel IAL simulation — Chemistry (d-Block Colour Bench, Carbon Alchemy) and beyond — and of the parent website that links them. Liquid Glass on a drifting palette glow, squircle corners, three typefaces, seven themes in light and dark, and calm, springy motion.

This book lists the **baseline** first (the rules every page starts from), then the rules added while building the simulations. The baseline is the minimum: build on it, never below it.

## Using it on a page

```html
<link rel="stylesheet" href="css/playground.css">   <!-- loads the fonts too -->
<script src="js/playground.js"></script>             <!-- window.Playground -->
<script>
  Playground.initTheme();                                // restore palette + mode, follow the OS on Auto
  Playground.themePicker(document.querySelector('#theme')); // the glass pill + popover
  Playground.indicators();                               // sliding pills on .tabs / .seg / .subtabs
  Playground.glint('.panel,.card,.tp-row');              // mouse-only accent glint
  Playground.boot();                                     // rise-in on first load only
</script>
```

Every colour is a CSS variable (`var(--accent)`, `var(--panel)` …). Never hard-code a hex in a page; the palette switcher only works through the variables. `Playground.setTheme({palette:'nord', mode:'dark'}, clickEvent)` switches by script.

---

## 1 · Baseline

1. **A range of popular UI themes, each with a light and a dark variant.** Seven palettes, fourteen variants (see Palettes), including our own grayscale Monochrome. Catppuccin is the default.
2. **Liquid Glass with squircle corners.** Translucent glass panels over a slow coloured glow; `corner-shape: squircle` wherever the browser supports it.
3. **Three fonts.** **PT Serif** (serif, display), **Geist** (sans, UI and body), **JetBrains Mono** (mono, labels and data).
4. **Consistent across similar simulations.** Same header, status line, controls, cards and motion everywhere; a new page reuses these components before inventing new ones.
5. **Fully responsive.** Every page works at any width from 320px to 1680px+, and the page body never scrolls sideways.
6. **Every design decision is written down** here (and in the project notes) the moment it is made.
7. **Ambitious, polished, creative.** Polish is part of the brief, not an extra.

## 2 · Page structure

- **Top bar holds exactly three things:** the title, the theme selector and the tab bubbles. Never scores, never stats.
- **One control height.** The theme pill and the tab bar share `--ctl` (44px; 42px on phones). Mismatched heights are a bug.
- **Status line under the top bar on every tab**, justified left/right:
  - left: the mode name in **bold** + a one-line hint, in `--muted`;
  - right: stat pills, each a mono uppercase label + a tabular number (`DISCOVERED 12/84`, `SOLVED`, `STREAK`, `BEST`, `WRONG GUESSES`, `SELF-TEST`). A value that changes **bumps**.
- **Hash routes with plain names** for every view and sub-view: `#lab`, `#reactions`, `#flowchart`.
- **No element id may equal a route name** (`id="reactions"` would make the browser jump to it on load). Suffix ids: `reactionsView`.

## 3 · Colour

### Tokens every variant defines
| token | role |
|---|---|
| `--bg` | page background |
| `--surf` | base of all glass fills |
| `--ink` | text, icons, bond lines |
| `--muted` | hints, labels, eyebrows (12px+) |
| `--line` | hairlines and outlines |
| `--accent` / `--accent-ink` | interaction (selected tab, primary button, focus, links) and text on it |
| `--redox` `--ligand` `--acidbase` `--amph` `--cond` | the reaction-type hues |
| `--b1` `--b2` `--b3` | the three background glow blobs |

### Derived with `color-mix` (never stored per palette)
`--panel` = 58% `--surf` · `--raised` = 80% · `--solid` = 92% `--surf` + `--bg` · `--rim` = 13% `--ink` · `--accent-soft` = 16% `--accent` · `--good` = `--acidbase` · `--bad` = `--redox`.

**Trace colours** `--ch1`…`--ch8` for graph series and oscilloscope channels, in this order: `--accent`, `--redox`, `--acidbase`, `--amph`, `--ligand`, `--cond`, then two mixes (`--redox`+`--amph`, an orange; `--accent`+`--acidbase`, a teal). Always assign them in order, so the first channel is always the accent.

### Theme switching
- Mode is **Auto / Light / Dark**. Auto follows the host page's `data-theme`, otherwise `prefers-color-scheme`.
- Palette and mode are saved per browser (localStorage, keys `chem-palette`, `chem-mode`).
- The **theme pill** shows four palette dots and **“Palette • Variant”**: a small dot separator, the variant in muted text (*Tokyo Night • Night*). Below 760px it becomes a round dots-only button.
- The **popover** lists every palette with a light and a dark swatch strip, plus the Auto/Light/Dark segmented control.
- Switching plays a **circular reveal from the click point** (View Transitions API).

## 4 · Surfaces

- **Glass** = translucent fill (`--panel` / `--raised`) + `backdrop-filter: blur(22px) saturate(175%)` + a 1px `--rim` border + an inset top highlight (`--hl`) + a soft drop shadow (`--shadow`) + a 155° sheen gradient (`--sheen`).
- **Background glow:** three large blurred blobs in `--b1`–`--b3` drift slowly behind everything (`<div class="aurora"><i></i><i></i><i></i></div>`). They stop under reduced motion.
- **Squircles:** inside `@supports (corner-shape: squircle)` the radii are 30 / 22 / 16 / 12px (`--r-xl` → `--r-sm`); the fallback is ordinary rounding at 20 / 15 / 11 / 8px. **Pills stay fully round.**
- **Diagram boxes and labels use a solid fill** (`--solid`) so arrows passing behind them stay legible.
- **Overlays** (modals, sheets, popovers, drawers) take everything shared from `src/styles/tokens.css` (issue #136):
  the backdrop is `--scrim` (`--scrim-soft` for dropdowns; the redesign makes `--scrim` a veil of the page's own colour),
  the stacking order is the `--z-*` scale (`--z-chrome` < `--z-drawer` < `--z-float` < `--z-modal` < `--z-sheet` < `--z-lift` …),
  and phone bottom sheets use `--sheet-r`, `--sheet-max-h`, `--sheet-shadow`, `--sheet-in` and the `--grab-*` handle.
  Never write a bare z-index number or a backdrop colour; a small `calc()` offset inside a layer is fine.
- **Components:** each piece of UI is one component in `src/components/ui/<name>/`, with a design page in
  [ui/](ui/README.md) (look, motion, behaviour, when to use it). Use those before writing anything new.

## 5 · Type

| use | face |
|---|---|
| display headings, titles, result names | **PT Serif 700** |
| UI and body | **Geist** (400 body, 650–700 UI) |
| eyebrows, labels, chips, stats, equations, data | **JetBrains Mono** |

- The page title has an **italic, accent-coloured first letter** (`<span class="d">C</span>arbon Alchemy`).
- Mono labels are uppercase with .08–.12em tracking. Numbers in stats are tabular.
- Equations: digits after an element become subscripts, `^2-` becomes a superscript, `->` an arrow, `<=>` an equilibrium arrow (`Playground.chem()`).

## 6 · Motion — subtle and calm

- **Easing:** spring `cubic-bezier(.34,1.45,.55,1)` (`--spring`) for interactions; ease-out `cubic-bezier(.2,.75,.2,1)` (`--ease-out`) for entrances.
- **Sliding indicator:** tabs and segmented controls have ONE pill that springs to the selection; sub-tabs have a sliding underline. It snaps on first placement, then always slides.
- **View switching** is one short crossfade: 0.3s, opacity + 3px lift. No blur, no re-staggering, so rapid switching never flashes.
- **Big rise-ins only on first load** (`.booting`, ~1.4s). Staggered cards, arrows drawing in and labels scaling in only when a list is redrawn by a filter change (`.enter`).
- **Glint:** a soft accent light follows a *mouse* pointer across glass cards (never touch).
- **Press** = scale .96. **Hover lifts** only on devices that hover.
- **Feedback:** a right answer pulses (`--good`), a wrong one shakes (`--bad`); new log entries slide in; detail panels crossfade.
- Entrance animations use `animation-fill-mode: backwards` so they never override resting transforms.
- **Everything is off under `prefers-reduced-motion`.**

## 7 · Responsive

- **Above 1180px:** title | theme pill | tabs on one row. **At 1180px and below:** title on its own row, then a 4-equal-column tab bar beside the theme pill.
- **480px and below:** short tab labels. **380px and below:** 12px tab text. **560px and below:** button grids go to 2 columns.
- Multi-column layouts collapse **3 → 2 → 1**; side lists become horizontal scrollers.
- **Flowcharts below 760px** transpose so chains run downward, use compact spacing, scale to fit (never below 74%) and show a “scroll sideways” hint if still too wide.
- **Phones (≤760px) never make you scroll between items and their drop target.** Items live in a bottom drawer (see Bottom drawer).
- Test at 320, 390, 580, 768, 900, 1024, 1280 and 1680px. The body never scrolls sideways.

## 8 · Text selection

- **Chrome is not selectable** (tabs, buttons, cards, labels, headings): it gets in the way of dragging and long-presses.
- **Useful content stays selectable:** equations, conditions, notes, names, formulae, codex / test / preparation text.
- Any selection is cleared when a drag starts.
- Content people will reuse gets a small **Copy** button that copies a clean plain-text version with Unicode sub/superscripts (`Playground.plain()`, `Playground.copy()`).

## 9 · Chemistry rules

- **The white tile stays light in every theme** (`--tilebg`, grid `--tilegrid`), so test-tube and precipitate colours read true.
- **Reaction-type colours come from each palette's own hues:**

| reaction family | token |
|---|---|
| redox / oxidation / reduction | `--redox` (red) |
| ligand exchange (inorganic) · substitution (organic) | `--ligand` (purple) |
| acid–base | `--acidbase` (green; blue-teal in Rosé Pine) |
| amphoteric (inorganic) · elimination (organic) | `--amph` (amber) |
| addition (organic) | `--accent` |
| condensation / hydrolysis (organic) | `--cond` (the seventh hue) |

- **Reaction views offer Cards and Flowchart layouts.** **Self-test uses four-option multiple choice**, with a running score in the status line.
- **Molecules** are inline SVG drawn from SMILES, with one global formula switch: **Skeletal / Displayed / Structural** (saved per browser). Displayed formulae use a right-angle grid. Heteroatoms are coloured **O = `--redox`, N = `--accent`, halogens = `--acidbase`, Mg = `--amph`**.
- A new product's **functional-group atoms glow** in its reaction-family colour.
- **Drag-and-drop reactions** happen in a transmutation circle: two drop slots over a slowly rotating alchemy sigil with a benzene-hexagon core. Mouse drags, touch long-presses, a tap also adds. A reaction fuses the slots into the centre, flashes, bursts particles in the family colour, then the product pops in with its equation, type badge and conditions.
- **No reaction:** the slots shake, a grey puff rises, and a toast explains why.
- **Identification tubes** sit on the white tile with animated colour changes, precipitates, silver mirror, bubbles, fumes and litmus strips.

## 9b · Physics rules (Circuit Builder)

- **Circuit symbols follow the Edexcel specification**: resistor as a rectangle, cell with a long (+) and short thick (−) plate, lamp as a circle with a cross, meters as circles with A / V, diode as a filled triangle and bar, thermistor and LDR as the resistor with their marks. Thin 2.8-unit strokes in `--ink`, bodies filled with `--solid` so wires and arrows never show through them.
- **The board is a dotted grid**, not the white tile: wires and symbols in `--ink`, junctions as solid dots, unconnected terminals as `--bad` rings. Display-only boards (Predict, Lab) crop to the circuit; on phones their labels are drawn 1.75× larger.
- **Current arrows** sit on every piece of wire (two on long runs), pointing the way the current flows: `--accent` for conventional current, `--cond` for electron flow (switchable, or off). Any real current shows clearly (at least 75% opacity, bolder for larger currents); below 1 µA they fade out. Predict hides them until the question is answered, and says so. They are static on purpose: an impression, not an animation, and cheap while time runs.
- **Light is colour from the palette:** a lit lamp glows `--amph` in proportion to its power; an LED glows in its own hue token (red `--redox`, yellow `--amph`, green `--acidbase`, blue `--accent`).
- **Meter readings** are dark mono pills beside the meter's name, 3 significant figures, amps below 0.1 A in mA. A hidden reading is an accent pill with “?”.
- **Numbers** carry an SI prefix and 3 significant figures (`25.3 mA`, `2.20 kΩ`); component labels drop trailing zeros (`2.2 kΩ`, `6 V`).
- **One syllabus switch** (“Units 2 & 3” / “+ Unit 4: capacitors”) under the status line gates every capacitor feature at once: the part, the clock, capacitor questions and the capacitor practical. It never hides parts already on the board.
- **Time:** with a capacitor on the board a time bar appears (Play/Pause, ×0.1 · ×1 · ×10, the clock, Discharge all) on an `--accent-soft` strip. A charged capacitor's + plate tints `--redox` and its − plate `--accent`, with small + and − marks. The inspector shows a live V–t and I–t trace (solid `--accent`) over the last 10 s of real time.
- **Oscilloscope:** every ammeter and voltmeter is a probe. Pinned probes show below the board on one time axis, Overlay (a voltage screen and a current screen) or Stacked (one lane each); channel colours run `--accent`, `--redox`, `--acidbase`, `--amph`, `--ligand`, `--cond`. Traces are signed, so meters carry a small muted + at their + terminal.
- **Angles:** parts turn in 45° steps (R) and wires run along the grid or at exactly 45°. A 45° part's terminals sit one grid step across and one down, so its leads are drawn √2 longer and its label sits beside it on the right.
- **Graphs** put the axes through the origin, use crosses for readings, a dashed `--accent` line for the true curve and a `--redox` line of best fit. Axis labels are written `I / A`, `V / V`, as on an exam paper.

## 9c · Physics rules (Projectile Lab)

- **Scenes are to scale**: one metre is the same length across and up, so angles look right. The view fits the shots (or the question) and glides to a new fit; one SVG unit is one CSS pixel, so labels stay readable on phones. Question and target scenes shrink their height to what they need; the Launch scene keeps a fixed height so sliders never make the page jump.
- **Components keep their colours everywhere**: horizontal is `--accent`, vertical is `--redox`, the resultant a dashed `--ink` arrow. Readings, shadows and arrows all follow this.
- **Strobe images** are hollow rings at equal time steps (a tidy 1, 2 or 5 × 10ⁿ s, about 12 per flight). **Shadows** project each image onto the ground (`--accent`) and the launch line (`--redox`).
- **Shots** take trace colours in order (`--ch1`…`--ch6`, at most six); older paths fade to 50%. A target hit turns the last path `--good`.
- **Set-up labels** (u, θ, h) are drawn on the scene, the unknown shown as “?”; dimension lines and their pills are `--amph`. A target is a `--acidbase` strip with a flag; walls and platforms are `--solid` with an ink outline; the cliff is `--solid` with a faint hatch.
- **Exam conventions**: g = 9.81 m s⁻², no air resistance in Predict and Target; units written m s⁻¹; given values without trailing zeros, answers to 3 significant figures.

## 9d · Physics rules (Star Lab)

- **Space is always dark.** The 3D views (life cycle, binaries) and the galaxy are on near-black in every theme; their HUD chips are dark glass with light text. Everything else follows the palette.
- **Two colour scales for stars.** 2D diagrams (HR dots, swatches, spectra) use the true black-body colour (`bbCss`), which is pale. The 3D view uses a saturated ramp in the same order (red → orange → yellow → white → blue) so stars don't all look white on screen.
- **3D sizes are compressed** (radius^0.28) in the life cycle, and binaries are drawn to scale with their orbit when they can be; the HUD always says which. Point sprites are capped at 72 px, and any non-finite value snaps back to its target, so the view can't black out; a lost WebGL context rebuilds itself on a new canvas.
- **The timeline is not to scale; the strip under it is.** Stage segments take the stage's colour; the current one is ringed.
- **HR diagrams** put hotter stars on the left, both axes logarithmic, spectral classes along the top, dashed lines of equal radius, the instability strip in amber, and labels for blue and red supergiants.
- **Every stage and system has Key facts**: the points an exam answer needs, in an accent-tinted box.
- **Exam conventions**: σ = 5.67 × 10⁻⁸, Wien 2.898 × 10⁻³ m K, L☉ = 3.83 × 10²⁶ W, 1 pc = 3.08 × 10¹⁶ m, answers to 3 s.f. with powers of ten written out.

## 9e · Physics rules (Particle Lab)

- **One 3D engine.** Every 3D view extends `Stage3D` (`src/sims/particles/gl.ts`) inside `View3D.svelte`: lazy-loaded three.js, capped point sprites, non-finite camera values reset, a lost WebGL context rebuilt on a new canvas, wheel zoom only after a click. A tab mounts its view the first time it is shown. Apparatus is always on near-black, like space in Star Lab.
- **Family colours, everywhere:** quarks `--redox`, leptons `--acidbase`, force carriers `--amph`, baryons `--accent`, mesons `--ligand`. Antiquarks are drawn with a dashed ring.
- **Symbols are typeset, not typed.** `Sym.svelte` draws the bar over the letter only (Σ̄⁻), stacks two scripts (Λc⁺), and is used for every particle shown as a symbol.
- **Antiparticles are computed** (`anti()` in `data.ts`) from the particle's record, never stored twice, so a card and its antiparticle always agree.
- **The specification marks the boundary.** Anything the spec doesn't name (strangeness, spin, interaction type, synchrotrons, collider detectors, nuclear radius) carries a dashed `beyond` chip; it is there for completeness, never needed for an answer.
- **Annihilation and pair production** run on the same real-but-slowed clock as the accelerators. Blue is matter and red antimatter (in a field: red positive, blue negative); photons are wavy lines, dashed where they cross a chamber, since they leave no track. Energy bars show before and after to one scale.
- **Conservation checks show every term**: Q, B and L (and each lepton family) are added up particle by particle before the ✓ or ✗; energy and momentum get their own rows.
- **Exam conventions**: data-sheet constants (e = 1.60 × 10⁻¹⁹ C, mₑ = 9.11 × 10⁻³¹ kg, mₚ = 1.67 × 10⁻²⁷ kg, h = 6.63 × 10⁻³⁴ J s, k = 8.99 × 10⁹ N m² C⁻²), 1 MeV = 1.60 × 10⁻¹³ J, Newtonian formulas as the course uses them, with the relativistic value shown beside them when they differ.

## 9f · Physics rules (Waves Lab)

- **Same engine as Particle Lab.** The 3D views extend `Stage3D` and sit in `View3D.svelte` (re-exported from `src/sims/waves/`); the layout, HUD chips, readings and practice styles come from `particles.css`, with one CSS file per tab. Apparatus is on near-black; graphs and panels follow the palette.
- **Every spec statement has a home.** Section 2.3 (statements 33–63) maps onto the tabs: Waves (33–37, 40), Ripple tank (39, 40, 50), Standing waves (37, 41–43, Core Practicals 4 and 5), Refraction (44–49, 55), Diffraction (50–54, Core Practical 6), Pulse–echo (55, 56), Photons (57–63). Anything further carries the dashed `beyond` chip.
- **Light has its true colour.** A laser, a spectral line or a photon is drawn in the colour of its wavelength (`lambdaRGB` in `consts.ts`); ultraviolet and infrared get a dim violet or red so they are never invisible.
- **Waves move in real time, slowed on request.** Every animated view has a slow-motion control rather than changing the physics to make it watchable.
- **Phase is written both ways**: radians as multiples of π and degrees, with “in phase” or “antiphase” where it applies.
- **Exam conventions**: h = 6.63 × 10⁻³⁴ J s, c = 3.00 × 10⁸ m s⁻¹, e = 1.60 × 10⁻¹⁹ C, mₑ = 9.11 × 10⁻³¹ kg, g = 9.81 N kg⁻¹; the electronvolt beside joules; answers to 3 s.f.

## 9g · Chemistry rules (Kinetics Lab)

- **Same engine as the physics labs.** The 3D views extend Particle Lab's `Stage3D` inside `View3D.svelte` (re-exported from `src/sims/kinetics/`); layout, HUD chips, readings and practice styles come from `particles.css`, with one CSS file per tab scoped under its root class (`kn-collide`, `kn-catalyst`, `kn-measure`, `kn-orders`, `kn-cp`, `kn-mech`, `kn-equil`, `kn-k`, `kn-industry`, `kn-practice`).
- **Every spec statement has a home.** Topic 9 (Unit 2), Topics 11 and 13 (Unit 4): Collisions (9.1, 9.2, 9.4, 9.8), Catalysts (9.5–9.8, 11.1ix, 11.11), Measuring rates (9.3, 11.3, 11.4), Rate equations (11.1, 11.2, 11.4, 11.5), Core practicals (9a, 9b, 10; 11.10, 11.12, 11.13), Mechanisms (11.6–11.9), Equilibrium (9.9, 9.10, 13.4, 13.5, 13.7), Kc and Kp (13.1–13.3, 13.9), Industry (9.11, 13.6, 13.8). Anything further carries the dashed `beyond` chip.
- **Ten tabs**: short labels from 1240 px, two rows of five on phones (four below 440 px).
- **Particles really react.** Collision and equilibrium views count real collisions with energies drawn from a Maxwell–Boltzmann distribution; nothing is faked to look right.
- **Exam conventions**: R = 8.31 J mol⁻¹ K⁻¹, T/K = θ/°C + 273, molar gas volume 24.0 dm³ mol⁻¹ at RTP, partial pressures in atm; units of k and K are always worked out, never copied.

## 9h · Chemistry rules (Atoms & Bonding Lab)

- **Same 3D engine as Particle, Waves and Kinetics Labs.** Every 3D view (`shapes3d.ts`, `orbitals3d.ts`, `lattices3d.ts`, `imf3d.ts`, `massspec3d.ts`) extends `Stage3D` inside `View3D.svelte`; layout, HUD chips, readings and practice styles come from `particles.css`, with all tab-specific rules scoped under `.ab-*` in `atoms.css`.
- **Every Unit 1 (WCH11) structure & bonding statement has a home**, plus Topic 8 intermolecular forces: Shapes & polarity (3.13–3.18, 3.22–3.24), Orbitals & filling (2.9–2.14), Ionisation energy (2.6–2.8, 2.15–2.18), Crystal lattices (3.1–3.12, 3.19–3.21), Intermolecular forces (3.25–3.29), Mass spectrometer (2.3–2.5), and Practice. Beyond-spec shapes (`XeF₄`, seesaw, T-shaped) and 3d orbital shapes carry the dashed `beyond` chip.
- **CPK-inspired 3D atom colours** read crisply on the near-black stage (`#03040a`); lone pairs are translucent purple lobes with two electron dots; positive/negative orbital wavefunction phases use blue and rose-pink.
- **Exam conventions**: Pauling electronegativities, 1st and successive ionisation energies in kJ mol⁻¹ from the Edexcel Data Booklet, Cr (`[Ar] 3d⁵ 4s¹`) and Cu (`[Ar] 3d¹⁰ 4s¹`) exceptions, 4s emptied before 3d in transition-metal ions, and Edexcel spellings throughout (`sulfur`, `aluminium`).

## 9i · Chemistry rules (Energetics Lab)

- **Same 3D engine.** Every 3D view (`calorimetry3d.ts`, `bonds3d.ts`, `bornhaber3d.ts`, `entropy3d.ts`) extends `Stage3D` inside `View3D.svelte`; shared layout, HUD chips, readings and practice styles come from `particles.css`, with all tab rules scoped under `.en-*` in `energetics.css`.
- **Every energetics and thermodynamics statement has a home**: Calorimetry & cooling-curve extrapolation (6.4–6.7, Core Practicals 4 & 5), Hess's law cycles (6.8–6.9), Mean bond enthalpies (6.10–6.12), Born–Haber staircase, lattice energy, polarisation and enthalpy of solution (12.1–12.7), Entropy and $\Delta G = \Delta H - T\Delta S$ feasibility (12.8–12.14), and Practice.
- **Colour coding for enthalpy direction**: endothermic steps (bond breaking, atomisation, IE, 2nd EA) use `--redox` (red/coral); exothermic steps (bond making, 1st EA, lattice energy) use `--accent` (blue) or `--good` (green) for feasible $\Delta G \le 0$.
- **Exam conventions**: $c = 4.18\text{ J g}^{-1}\text{ K}^{-1}$, standard conditions 298 K / 100 kPa, explicit sign on every $\Delta H$, $\Delta S$ and $\Delta G$, and unit conversion ($\div 1000$) shown between $\text{J K}^{-1}\text{ mol}^{-1}$ and $\text{kJ mol}^{-1}$.

## 9j · Physics rules (Fields Lab)

- **Same 3D engine & global perf integration.** Every 3D view (`electric3d.ts`, `magnetic3d.ts`, `lorentz3d.ts`, `induction3d.ts`, `gravity3d.ts`) extends `Stage3D` inside `View3D.svelte`, inheriting lazy bloom, resolution scaling, FPS cap and `FpsMeter`. Custom animation loops (`Induction.svelte`) gate frames with `frameReady()` and respect `isReducedMotion()`; score progress is registered in `src/lib/progress.ts`.
- **Every Unit 4 fields statement has a home**, plus Unit 5 gravitational comparison: Electric fields & equipotentials (`#electric`), Magnetic fields & `F = BIL sin θ` (`#magnetic`), Charged particles `r = mv/BQ` & velocity selector `v = E/B` (`#lorentz`), Faraday & Lenz EM induction (`#induction`), Gravitational potential well & Gravity vs Electric comparison (`#gravity`), and Practice (`#practice`).
- **Vector colour conventions**: positive charge / North pole = red, negative charge / South pole / B-field = blue, current / velocity = amber, magnetic / centripetal force = green.
- **Exam conventions**: data-sheet constants ($k = 8.99 \times 10^9\text{ N m}^2\text{ C}^{-2}$, $G = 6.67 \times 10^{-11}\text{ N m}^2\text{ kg}^{-2}$, $e = 1.60 \times 10^{-19}\text{ C}$, $m_e = 9.11 \times 10^{-31}\text{ kg}$, $m_p = 1.67 \times 10^{-27}\text{ kg}$), SI units throughout (`V m⁻¹`, `N C⁻¹`, `N kg⁻¹`, `Wb`).

## 9k · Chemistry rules (Acid–Base Lab)

- **Same 3D engine & global perf integration.** Every 3D view (`strength3d.ts`, `burette3d.ts`, `buffers3d.ts`) extends `Stage3D` inside `View3D.svelte`, inheriting lazy bloom, resolution scaling, FPS cap and `FpsMeter`. All tab rules are scoped under `.ac-*` in `acidbase.css` and score progress is registered in `src/lib/progress.ts`.
- **Every Topic 14 (WCH14) acid–base statement has a home**, plus WCH13 burette skills: Strong vs weak dissociation, $K_a$ and $K_w(T)$ (`#strength`), all four titration curves with half-neutralisation $\text{pH} = \text{p}K_a$ and indicator overlay bands (`#titration`), 3D burette bench on a white tile with concordant-titre table (`#burette`), live ethanoate and blood buffers (`#buffers`), Brønsted–Lowry conjugate pairs & salt hydrolysis (`#salts`), and Practice (`#practice`).
- **White tile stays bright** under the 3D conical flask so phenolphthalein's faint pale pink and methyl orange's peach-orange end-points read clearly.
- **Exam conventions**: $K_w = 1.00 \times 10^{-14}\text{ mol}^2\text{ dm}^{-6}$ at 298 K, pH reported to 2 decimal places, burette readings to 0.05 cm³, and weak-acid approximation shown beside the exact quadratic value.

## 10 · Voice

Plain, exam-accurate and short. Status hints are one line, verbs first (“Drag or tap a compound and a reagent into the circle.”). Explanations say *why* in one sentence (“Reflux keeps the aldehyde in the flask until it is fully oxidised.”). Spellings follow the Edexcel specification: sulfur, aluminium, colourless, ethanoic acid. No emoji in the UI.

## 11 · Iconography and imagery

There is no logo; the title in PT Serif with its italic accent letter is the mark. Icons are thin line drawings (1.6–1.8px strokes, round caps) in `currentColor`. Chemistry is drawn, never photographed: molecules, glassware and apparatus are SVG, the apparatus on the white tile.
