# Opt-in simulation Controls drawer

Fields Lab → Charged Particles is the first consumer of the small
`Drawer.SimControls` adapter. The drawer shell, finger-following animation,
notch, safe area, focus, scroll and viewport-keyboard handling come from
`Drawer.Persistent`. The adapter only supplies preference wiring and the lab's
existing content snippet. It uses the shared 50% and 94% stops.

The lab observes the saved layout and shared device surface via
`watchNextPhone`. Only the active mode on a New Beta phone marks its layout
`data-app-workspace-manual`, so the generic workspace never takes ownership
of this sheet. Keeping the actual stage outside that ownership avoids the
generic workspace's stage resizing. The 2D/3D view is created once in its
original branch; results and sliders stay together in one Controls drawer.
Classic and larger screens render the original inline side panel.

For another single-pane lab, first check that its side panel does not rely on
being a direct layout child for chart sizing or keyboard/drag handling. Move its
existing markup into a snippet, use an explicit stable tool/mode preference
namespace, and test the real stage and all controls. Use
`Drawer.PersistentGroup` for modes with multiple genuine drawers, preserving
their existing pane membership and per-pane state. This adapter is single-pane
only; it does not replace the accepted Graph viewport/anchor path or Carbon's
specialized inventory. The native header remains independent and wins the
browser's top layer; changing modes unmounts the drawer for the old mode.

See `scripts/test-mobile-fields-drawer.mjs` for the targeted browser check.
