import { store } from './util';

export type DrawerSnap = 'compact' | 'expanded';

/** Save each pane's settled height with Arsenal's normal backup/reset data. */
export function drawerSnapMemory<P extends string>(namespace: string, initial: (pane: P) => DrawerSnap) {
  const key = (pane: P) => `drawer-snap:${encodeURIComponent(namespace)}:${encodeURIComponent(pane)}`;

  function readSnap(pane: P): DrawerSnap {
    // Read through to storage on every open. Import, reset or a second tab can
    // change preferences while this drawer remains mounted.
    const saved = store.get<unknown>(key(pane), undefined);
    return saved === 'compact' || saved === 'expanded' ? saved : initial(pane);
  }

  function saveSnap(pane: P, snap: DrawerSnap) {
    store.set(key(pane), snap);
  }

  return { readSnap, saveSnap };
}
