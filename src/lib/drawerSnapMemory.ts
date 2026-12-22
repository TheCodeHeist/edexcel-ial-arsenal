export type DrawerSnap = 'compact' | 'expanded';

/** Remember settled heights independently without requiring browser storage. */
export function drawerSnapMemory<P extends string>(namespace: string, initial: (pane: P) => DrawerSnap) {
  const memory = new Map<P, DrawerSnap>();
  const key = (pane: P) => `arsenal:${namespace}:drawer-snap:${pane}`;
  function readSnap(pane: P): DrawerSnap {
    const previous = memory.get(pane);
    if (previous) return previous;
    try {
      const saved = localStorage.getItem(key(pane));
      if (saved === 'compact' || saved === 'expanded') return saved;
    } catch { /* Storage is optional. */ }
    return initial(pane);
  }
  function saveSnap(pane: P, snap: DrawerSnap) {
    memory.set(pane, snap);
    try { localStorage.setItem(key(pane), snap); } catch { /* Keep the in-memory value. */ }
  }
  return { readSnap, saveSnap };
}
