# Atoms and Bonding mobile Controls regression

All six modes use the shared `Drawer.SimControls` adapter; Atoms supplies a full accessible panel title and the short visible “Controls” label. Classic continues to render its original inline side panel.

Run the checks with Chromium and Playwright against the real Atoms and Bonding Lab at `/chemistry/atoms-bonding-lab/` on `pnpm dev` or a built `dist/` served over HTTP:

```sh
ARSENAL_URL=http://127.0.0.1:4321 node scripts/test-mobile-atoms-controls.mjs
ARSENAL_URL=http://127.0.0.1:4321 ARSENAL_CASE=webgl node scripts/test-mobile-atoms-controls.mjs
```

Playwright is optional test tooling, not an application dependency. Set `PLAYWRIGHT_MODULE` to an existing Playwright installation if it cannot be resolved from the repository, and set `CHROMIUM_EXECUTABLE` if using a compatible system Chromium instead of Playwright's browser. `ARSENAL_URL` defaults to `http://127.0.0.1:4321`. Each browser context sets its own layout preference and blocks service workers and cross-origin requests. Only the two optional Vercel analytics script responses are ignored on static servers.

- The default run checks the six Controls panels, real controls in each mode, stationary stage and finger-following snap, independent saved heights, touch and keyboard operation, the native Practice picker, and unchanged Classic phone and Beta desktop behavior.
- `ARSENAL_CASE=viewport` runs the 320×568 and asymmetric-safe-area 667×375 drag and layout checks. It checks document width in all six modes and the existing wrapped molecule choices in Shapes.
- `ARSENAL_CASE=portrait` runs the focused six-mode functional sweep; `ARSENAL_CASE=native` checks trusted Practice selection after dragging open the native picker.
- `ARSENAL_CASE=webgl` enables SwiftShader and checks a live WebGL canvas in Shapes, Orbitals, Lattices, Intermolecular Forces and Mass Spectrometer. It verifies the rendered canvas stays put and still accepts keyboard input. Ionisation Energy uses SVG and is covered by the default run.
- `ARSENAL_CASE=evidence` captures the demo Shapes screen with and without Controls in light and dark themes, including narrow portrait and short landscape. Set `ARSENAL_EVIDENCE_DIR` to an output directory outside the repository.

These are Chromium emulations, not a real iPhone Safari pass.
