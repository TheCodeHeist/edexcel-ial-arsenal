/* Where answers are kept: IndexedDB, which holds far more than localStorage's ~5 MB (handwriting and photos add up)
   and which a browser can be asked to keep (navigator.storage.persist). Falls back to localStorage where IndexedDB
   is missing or refuses to open (some private windows). Keys are the same 'solve-<paper>' names either way. */

const NAME = 'arsenal-solve', STORE = 'answers';
let dbp: Promise<IDBDatabase | null> | null = null;

function db(): Promise<IDBDatabase | null> {
  return (dbp ??= new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') return res(null);
      const r = indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
      r.onblocked = () => res(null);
    } catch { res(null); }
  }));
}

function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then((d) => new Promise<T>((res, rej) => {
    if (!d) return rej(new Error('no-idb'));
    const tx = d.transaction(STORE, mode);
    const r = f(tx.objectStore(STORE));
    tx.oncomplete = () => res(r.result);
    tx.onerror = tx.onabort = () => rej(tx.error ?? new Error('idb'));
  }));
}

const lsKey = (k: string) => 'arsenal-' + k;

export async function dbGet<T>(key: string): Promise<T | undefined> {
  try { return (await run<T | undefined>('readonly', (s) => s.get(key))) ?? undefined; }
  catch {
    try { const v = localStorage.getItem(lsKey(key)); return v === null ? undefined : JSON.parse(v); } catch { return undefined; }
  }
}

/** Throws when nothing could store it (out of space): the caller tells the student. */
export async function dbSet(key: string, value: unknown): Promise<void> {
  try { await run('readwrite', (s) => s.put(value, key)); }
  catch (e) {
    if ((e as Error).message !== 'no-idb') throw e;
    localStorage.setItem(lsKey(key), JSON.stringify(value));
  }
}

export async function dbDel(key: string): Promise<void> {
  try { await run('readwrite', (s) => s.delete(key)); } catch { /* fall through */ }
  try { localStorage.removeItem(lsKey(key)); } catch { /* blocked */ }
}

/** Ask the browser not to clear our storage when space runs low (or, on Safari, after a week away). Asked once per
    visit, on the student's first edit. Chrome and Safari decide by themselves without asking; Firefox asks once. */
let asked = false;
export async function keepStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    if (asked) return false;
    asked = true;
    return await navigator.storage.persist();
  } catch { return false; }
}
