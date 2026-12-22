// Run with Node 22.15+ (native TypeScript stripping and synchronous module hooks).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// Vite resolves the app's extensionless TypeScript imports. Mirror that for
// this focused test so both the preference and real backup code are exercised.
const hook = registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.') || !context.parentURL?.endsWith('.ts')) throw error;
      return next(specifier + '.ts', context);
    }
  },
});
const { drawerSnapMemory } = await import('../src/lib/drawerSnapMemory.ts');
const { clearAllProgress, exportArsenalData, importArsenalData } = await import('../src/lib/progress.ts');
hook.deregister();

class MemoryStorage {
  #entries = new Map();
  get length() { return this.#entries.size; }
  key(index) { return [...this.#entries.keys()][index] ?? null; }
  getItem(key) { return this.#entries.get(key) ?? null; }
  removeItem(key) { this.#entries.delete(key); }
  setItem(key, value) { this.#entries.set(key, String(value)); }
}

function withStorage(t, descriptor) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...descriptor });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
}

test('defaults, pane namespaces, and live backup/reset/restore', (t) => {
  withStorage(t, { value: new MemoryStorage() });
  const bench = drawerSnapMemory('bench', (pane) => pane === 'stock' ? 'expanded' : 'compact');
  const other = drawerSnapMemory('other', () => 'compact');
  assert.equal(bench.readSnap('stock'), 'expanded');
  assert.equal(bench.readSnap('notebook'), 'compact');
  bench.saveSnap('notebook', 'expanded');
  bench.saveSnap('stock', 'compact');
  assert.equal(other.readSnap('notebook'), 'compact');
  assert.equal(drawerSnapMemory('bench', () => 'expanded').readSnap('stock'), 'compact');

  localStorage.setItem('arsenal-layout', '"next"');
  const backup = exportArsenalData();
  const { data } = JSON.parse(backup);
  assert.equal(data['arsenal-drawer-snap:bench:notebook'], '"expanded"');
  assert.equal(data['arsenal-drawer-snap:bench:stock'], '"compact"');
  clearAllProgress();
  assert.equal(localStorage.getItem('arsenal-layout'), '"next"');
  assert.equal(bench.readSnap('notebook'), 'compact');
  assert.equal(bench.readSnap('stock'), 'expanded');
  assert.deepEqual(importArsenalData(backup), { ok: true, count: 3 });
  assert.equal(bench.readSnap('notebook'), 'expanded');
  assert.equal(bench.readSnap('stock'), 'compact');
});

test('invalid data and old preview keys cannot override the current default', (t) => {
  withStorage(t, { value: new MemoryStorage() });
  const memory = drawerSnapMemory('physics', () => 'compact');
  localStorage.setItem('arsenal:physics:drawer-snap:controls', 'expanded');
  for (const invalid of ['expanded', '"half"', '{"snap":"expanded"}']) {
    localStorage.setItem('arsenal-drawer-snap:physics:controls', invalid);
    assert.equal(memory.readSnap('controls'), 'compact');
  }
  clearAllProgress();
  assert.equal(memory.readSnap('controls'), 'compact');
});

test('blocked storage is safe and cannot leave a module cache overriding reset', (t) => {
  withStorage(t, { get() { throw new Error('blocked'); } });
  const memory = drawerSnapMemory('physics', () => 'expanded');
  assert.doesNotThrow(() => memory.saveSnap('controls', 'compact'));
  assert.equal(memory.readSnap('controls'), 'expanded');
});
