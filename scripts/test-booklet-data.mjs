/* The Formula & Data Booklet's data (src/data/databooklet.ts, mathsbooklet.ts, booklet.ts) has the shape of the printed
   booklets: every formula typesets, nothing is missing from a table, and each section says which papers it comes with.
   It can't tell whether a value was copied correctly; that is done by eye against Pearson's PDFs.
   Run: node scripts/test-booklet-data.mjs */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import katex from 'katex';

// vite comes with astro, not with the site, so it's looked up from there
const { createServer } = await import(pathToFileURL(createRequire(createRequire(import.meta.url).resolve('astro')).resolve('vite')).href);

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
try {
  const D = await vite.ssrLoadModule('/src/data/databooklet.ts');
  const M = await vite.ssrLoadModule('/src/data/mathsbooklet.ts');
  const { BOOKS, isGiven } = await vite.ssrLoadModule('/src/data/booklet.ts');

  let formulae = 0;
  for (const book of Object.values(BOOKS)) {
    const codes = book.papers.map((p) => p.code), ids = book.sections.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length, `${book.id}: a section id is used twice`);
    for (const s of book.sections) {
      assert.ok(s.given.every((c) => codes.includes(c)), `${s.id}: given in a paper that isn't one of the subject's`);
      assert.equal(!!s.learn, s.given.length === 0, `${s.id}: "learn" and "given" disagree`);
      const names = (s.constants ?? []).map((c) => c.name);
      assert.equal(new Set(names).size, names.length, `${s.id}: two constants share a name`);
      for (const r of (s.groups ?? []).flatMap((g) => g.rows)) {
        assert.ok(r.label && r.eq, `${s.id}: a row has no label or no plain text`);
        for (const t of [...(r.tex ?? []), ...(r.ltex ? [r.ltex] : [])]) {
          assert.doesNotThrow(() => katex.renderToString(t, { throwOnError: true, strict: 'ignore' }), `${s.id}: ${r.label}: ${t}`);
          formulae++;
        }
      }
    }
  }

  // the Periodic Table: every element once, each in a box of its own
  assert.deepEqual(D.ELEMENTS.map((e) => e.z), Array.from({ length: 111 }, (_, i) => i + 1));
  for (const key of ['sym', 'name']) assert.equal(new Set(D.ELEMENTS.map((e) => e[key])).size, 111, `an element ${key} is repeated`);
  assert.equal(new Set(D.ELEMENTS.map((e) => `${e.row}/${e.col}`)).size, 111, 'two elements share a box');
  assert.ok(D.ELEMENTS.every((e) => /^(\d+(\.\d)?|\[\d+\])$/.test(e.ar)), 'a relative atomic mass is not a number');
  // the masses rise with proton number, except for the pairs that really are the other way round
  const mass = (e) => Number(e.ar.replace(/[[\]]/g, ''));
  const down = D.ELEMENTS.filter((e, i) => i && mass(e) < mass(D.ELEMENTS[i - 1])).map((e) => e.sym);
  console.log('lighter than the element before:', down.join(' '));

  assert.equal(D.CHEM_ELECTRODE.length, 31);
  assert.equal(D.CHEM_INDICATORS.length, 10);
  const volts = D.CHEM_ELECTRODE.map((r) => Number(r.eq.replace('−', '-').replace(/[^\d.+-]/g, '')));
  assert.ok(volts.every((v, i) => Number.isFinite(v) && (!i || v >= volts[i - 1])), 'the electrode potentials are out of order');
  assert.ok(M.RANDOM.length === 20 && M.RANDOM.every((r) => r.join('').length === 40), 'the random numbers are not 20 rows of 40');

  // who gets what (Pearson's specifications, and the papers themselves)
  const given = (book, paper) => BOOKS[book].sections.filter((s) => isGiven(s.given, paper)).map((s) => s.id);
  assert.deepEqual(given('chem', 'WCH11'), ['c-pt']);
  assert.ok(given('chem', 'WCH15').includes('c-e'));
  assert.deepEqual(given('phys', 'WPH11'), ['p-data', 'p-1']);
  assert.deepEqual(given('phys', 'WPH14'), ['p-data', 'p-1', 'p-2', 'p-4']);
  assert.deepEqual(given('bio', ''), []);
  assert.deepEqual(D.PHYS_CONSTANTS.filter((c) => c.given.includes('WPH11')).length, 2);
  console.log(`booklet data: ok, ${formulae} formulae typeset`);
} finally { await vite.close(); }
