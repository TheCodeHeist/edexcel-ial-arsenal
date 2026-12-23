# d-Block mobile drawer regression

The browser test opens the real Colour Bench at `/next/chemistry/d-block-colour-bench/` (and the original Classic route). Run it with Chromium and Playwright against either `pnpm dev` or the built `dist/` served over HTTP. Playwright is test tooling for the calling machine, not an application dependency.

```sh
ARSENAL_URL=http://127.0.0.1:4321 node scripts/test-mobile-dblock-drawer.mjs
```

- `ARSENAL_URL` is the site origin; the default is `http://127.0.0.1:4321`.
- `PLAYWRIGHT_MODULE` can point to an existing Playwright installation outside this repo; otherwise the script resolves `playwright`.
- `CHROMIUM_EXECUTABLE` can point to a compatible system Chromium; otherwise Playwright's installed Chromium is used.
- Leave `ARSENAL_CASE` unset for the full run, or use `scroll` for physical page scrolling and bottom rail contact in all three bench modes, `landscape` for the asymmetric-safe-area check, and `narrow-legacy` for the narrow phone and legacy cases.

The full run exercises the Stock and Notebook defaults and independent saved heights, trusted notch drag, 97% safe-area-bounded full and original pane-specific compact heights, moving-notch hit testing, a fixed bench and launcher, touch targets for the final Zinc and Air choices, native Settings and Search, keyboard focus, and Atlas round-trips. It also checks the shared tube icons and collapsible Atlas, plus Classic phone and Beta desktop. The browser contexts isolate settings and block service workers and cross-origin requests. A static server does not serve the two optional Vercel analytics scripts, so only those known script errors are ignored. These are Chromium emulations, not a substitute for an iPhone Safari pass.

For the bottom-scroll regression, the 88px + safe-area reserve belongs inside the phone lab canvas rather than on body. Keep the active bench canvas unclipped so a fixed rail cannot be hidden by that ancestor during Safari scrolling. Atlas retains the normal clip and no visible bench rail. Chromium verifies the clipping invariant and trusted taps; confirm actual scrolling on physical iPhone Safari as well.
