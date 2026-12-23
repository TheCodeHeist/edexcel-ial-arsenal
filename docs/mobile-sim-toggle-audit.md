# Independent simulation toggle audit

Review baseline: upstream `398eaa90`. This inventory distinguishes Boolean controls from exclusive selectors,
transport, numeric controls and semantic feedback. The New Design phone color rule is described in
[Toggle](../design-system/ui/toggle.md). The styling does not alter dimensions, event handlers, layout or
state persistence.

| Tool | Independent controls in scope | Separate or unchanged |
| --- | --- | --- |
| Acid Base | No independent pressed action found | Substance, indicator and preset choices, transport |
| Atoms and Bonding | Covalent radius, ionisation mystery, lattice electrons, orbital axes and noble gas form; lone pairs, angle, dipoles | Molecule and sample choices; wrapped chips, quiz feedback |
| Carbon Alchemy | No consumer edits in this patch | UV, dry, Free Play and Self-test are candidate opt-ins for the maintainer; chemistry and inventory remain untouched |
| Circuit Builder | Oscilloscope, values, Inspector meter pins, true curve | Scope channel colors identify signals; examples, selected parts and capacitor switch actions remain distinct |
| d-Block Colour Bench | Colour Atlas self-test mode | Family tones, selected stock and answer feedback |
| Decision Maths | Existing checkboxes: Routes endpoint, integer model/points, Quiz me | Step actions, examples, graph and route choices |
| Energetics | Insulating lid, custom Hess values and custom entropy values | Stage Play/Pause, reaction and pathway choices and Practice |
| Fields Lab | Equipotentials, field lines, compass, commutator, current/field reversal, existing 2D/3D view toggle buttons | Geostationary is a preset action, selected magnet polarity flip is a one-shot action, motor choices remain exclusive |
| Graph Lab | Grid and GeoGebra tools; existing Plot checked points checkbox | Guide and unit categories, existing equation/plot state |
| Kinetics | Compare temperature, box particles, tail scale, uncatalysed curve, equilibrium catalyst/chlorine; existing excess-B checkbox | Catalysed curve keeps existing family tone; catalyst recipe choices, steps, exclusive Seg and quiz answers unchanged |
| Mechanics | Centre of Mass hang view; existing resolve-components and collision-wall checkboxes | Transport, trial views, preset rows and Practice |
| Particle Lab | Independent source chips; existing background cosmic/radon checkboxes | Detector/foil/species/event choices and contrast-coded outcome states |
| Projectile Lab | Aim line, strobe, air/ground shadows, velocity components | Fire/Play/Pause and saved-shot identity/color |
| Star Lab | Slow turn, HR regions/radius/life tracks/names, add dark energy | Stage transport, stellar model/specification choices |
| Stats Lab | Compare box plots, regression, residuals and click-to-add; existing estimated parameter and CLT confidence checkboxes | Model or hypothesis choices, critical region and verdict colors |
| Waves Lab | Pressure/drawn sideways; Ripple strobe/lines/Huygens; existing Standing and Light checkboxes | Medium/source and other Seg options, transport and trace tones |

Validation: `scripts/test-mobile-sim-toggles.mjs` checks actual toggle state changes and computed foreground/background
in normal light and dark palettes, and verifies the scoped change does not affect Classic, tablet or desktop.
The source audit includes controls not represented by this compact browser suite. For a release, also confirm
physical iPhone colors and focus in portrait and short landscape.
