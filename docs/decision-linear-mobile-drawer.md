# Decision Lab: Linear Programming drawer proof

Only Linear Programming (Decision Lab, `#lp`) on phone New Beta uses
`Drawer.Persistent`. Its original formulation inputs and result table render
in the persistent sheet; the existing graph remains independent. Classic,
desktop and the other Decision Lab modes keep the original workspace. The
active layout marks itself as manually owned to avoid a second generic
workspace controller.

The shared drawer raises for text or numeric entry without saving a temporary
keyboard snap; only an intentional user snap updates the workspace's backup
preference. Numeric controls keep a 16px font on the mobile path to avoid
Safari zooming the viewport on focus.

`scripts/test-mobile-decision-drawer.mjs` exercises the real Linear route,
numeric keyboard events, a browser-simulated visual viewport reduction,
stage action, native Tools and Kernel handoff, manual snap memory and
Classic/desktop fallbacks. The viewport simulation is not a physical iPhone
keyboard test.
