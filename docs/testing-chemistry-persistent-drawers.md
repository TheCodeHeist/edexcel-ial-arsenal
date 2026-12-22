# Chemistry persistent Controls drawer regression

This optional real-browser smoke check targets mobile Beta native Controls in
Acid Base Titration and Buffers, and Energetics Hess and Calorimetry. It does not validate 3D rendering:
WebGL is disabled so the checks can focus on controls and the existing stage.

Start Arsenal (for example, `pnpm dev`) or serve the built site. Install
Playwright separately if it's not already available:

```sh
test_deps="$(mktemp -d)"
npm install --prefix "$test_deps" playwright
"$test_deps/node_modules/.bin/playwright" install chromium
NODE_PATH="$test_deps/node_modules" node scripts/test-mobile-chemistry-persistent.cjs http://localhost:4321
```

The URL defaults to `http://localhost:4321`. Set `CHROMIUM_PATH` to use an
existing Chromium and `PLAYWRIGHT_MODULE` to specify an existing Playwright
module. The test hides Astro's dev-only toolbar; no site code is changed.

The smoke check covers portrait and landscape New Beta, fixed stage position,
the real indicator and experiment sliders, notch snap heights, memory across
closing and reloading, the existing Modes selector, and no change to Practice,
Classic phone, Beta tablet, or Beta desktop. This uses Chromium emulation, not
physical iPhone Safari.
