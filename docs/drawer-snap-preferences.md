# Simulation drawer heights

Use `drawerSnapMemory(scope, defaultForPane)` for a simulation drawer that
remembers its compact or expanded height. Pass its `readSnap` and `saveSnap`
callbacks to the drawer; use a unique stable scope per tool or mode and a stable
pane ID. Save only settled heights, never the closed state or a transient drag.

Preferences use the shared JSON `arsenal-` storage namespace. The next open reads
the current value, so a backup import or Clear All Progress takes effect even
when a component remains mounted. Missing, invalid or unavailable storage uses
the caller's default. Unreleased preview builds used `arsenal:…:drawer-snap:…`
keys; those are deliberately ignored so they cannot reappear after a reset.

Focused check: `node --test scripts/test-drawer-snap-memory.mjs`.
