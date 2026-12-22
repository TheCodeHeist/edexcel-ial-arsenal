# Graph Lab mobile viewport regression

This optional browser check runs against an already running Arsenal server. It
loads real GeoGebra over HTTPS, using Chromium with software WebGL. No network
stubs, certificate overrides, or project dependency changes are needed. Internet
access to GeoGebra's provider and a working Chromium installation are required.

Start Arsenal (for example, `pnpm dev`). If Playwright isn't already installed
somewhere Node can find it, install it into a temporary prefix:

```sh
test_deps="$(mktemp -d)"
npm install --prefix "$test_deps" playwright
"$test_deps/node_modules/.bin/playwright" install chromium
NODE_PATH="$test_deps/node_modules" node scripts/test-mobile-graph-viewport.cjs http://localhost:4321
```

The URL defaults to `http://localhost:4321`. Set `CHROMIUM_PATH` to use an
already installed Chromium instead of the downloaded executable. For an
existing Playwright installation not on Node's module path, set
`PLAYWRIGHT_MODULE` to its module directory.

In both Classic and New Beta, the test opens a fresh 390×844 portrait and
a 667×375 landscape Graph 3D stage. It enters a point in Controls, returns
to the Stage, and rotates to 320×680 and back. It checks the
actual canvas height, stage scrolling, live GeoGebra objects, displayed
equations, and stored expressions/window. It also checks New Beta phone 2D
equation entry and desktop 3D equation entry. This is
Chromium emulation, not an iPhone Safari test.
