# Mechanics persistent Controls drawer regression

Start Arsenal with `pnpm dev`, or serve the compiled site. If Playwright is not
already available to Node, install it separately:

```sh
test_deps="$(mktemp -d)"
npm install --prefix "$test_deps" playwright
"$test_deps/node_modules/.bin/playwright" install chromium
NODE_PATH="$test_deps/node_modules" node scripts/test-mobile-mechanics-controls.cjs http://localhost:4321
```

Optional: set `PLAYWRIGHT_MODULE` or `CHROMIUM_PATH` to use existing browser-test
dependencies, and `MECHANICS_MODES=inclined,pulleys` or
`MECHANICS_MODES=moments,collisions` to test only one pair.

The script checks New Beta phone portrait and landscape, live parameter edits,
stage transport and working, snap memory across close/reload and independent
pulley/ladder/collision submodes, plus unchanged Practice, Classic phone,
New Beta tablet, and desktop. Chromium emulation is not physical Safari.
