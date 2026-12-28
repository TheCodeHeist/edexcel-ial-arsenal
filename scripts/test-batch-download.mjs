import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { prepareBatch, selection } from '../src/lib/papers/batchDownload.ts';

const print = new TextEncoder().encode('%PDF-1.4\nTest PDF body');
const published = (year, month, variant, ms = true) => ({
  year, month, variant,
  qp: { url: `https://archive.test/${year}-${month}${variant ?? ''}-qp.pdf`, provider: 'Test archive' },
  ...(ms ? { ms: { url: `https://archive.test/${year}-${month}${variant ?? ''}-ms.pdf`, provider: 'Test archive' } } : {}),
});

test('WPH14 registry coverage, missing mark schemes, years and alternatives', async () => {
  const { readdir } = await import('node:fs/promises');
  const dir = new URL('../registry/physics/papers/', import.meta.url);
  const papers = await Promise.all((await readdir(dir)).filter(f => f.startsWith('WPH14_') && f.endsWith('.json')).map(async f => {
    const p = JSON.parse(await readFile(new URL(f, dir), 'utf8'));
    const source = s => ({ url: s.url, provider: s.via.name });
    return { year: p.series.slice(0, 4), month: p.series.slice(5), variant: p.variant,
      qp: source(p.source.qp), ...(p.source.ms ? { ms: source(p.source.ms) } : {}) };
  }));
  // The registry grows when Pearson releases new papers or schemes; test the selection against the source,
  // not against a count that is expected to change.
  const years = papers.map(p => p.year).sort();
  const first = years[0], last = years.at(-1);
  const count = ps => ps.length + ps.filter(p => p.ms).length;
  const all = selection(papers, first, last, 'both', true);
  assert.equal(all.papers, papers.length);
  assert.equal(all.files.length, count(papers));
  assert.equal(all.missing.length, papers.filter(p => !p.ms).length);
  assert.equal(new Set(all.files.map(f => f.path)).size, all.files.length);
  assert.equal(selection(papers, first, last, 'qp', true).files.length, papers.length);
  assert.equal(selection(papers, first, last, 'ms', true).files.length, papers.filter(p => p.ms).length);
  const recent = papers.filter(p => p.year === last);
  assert.equal(selection(papers, last, last, 'both', false).files.length, count(recent.filter(p => !p.variant)));
  assert.equal(selection(papers, last, last, 'both', true).files.length, count(recent));
  const missing = selection([published('2026', '10', 'A', false)], '2026', '2026', 'both', true);
  assert.deepEqual(missing.missing, ['Oct 2026 (A)']);
  assert.equal(missing.files[0].path, '2026/Oct 2026 (A) QP.pdf');
});

function entries(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const decoder = new TextDecoder();
  const out = new Map();
  let pos = 0;
  while (view.getUint32(pos, true) === 0x04034b50) {
    const length = view.getUint32(pos + 18, true);
    const nameLength = view.getUint16(pos + 26, true);
    const extra = view.getUint16(pos + 28, true);
    const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLength));
    pos += 30 + nameLength + extra;
    out.set(name, bytes.subarray(pos, pos + length));
    pos += length;
  }
  assert.equal(view.getUint32(pos, true), 0x02014b50);
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(bytes.length - 12, true), out.size);
  return out;
}

test('ZIP preserves original bytes, names, and source attribution', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(print));
  const { files, missing } = selection([published('2026', '10', 'A', false), published('2025', '01')], '2025', '2026', 'both', true);
  const result = await prepareBatch(files, missing, new AbortController().signal, () => {});
  assert.equal(result.saved.length, 3);
  assert.equal(result.skipped.length, 0);
  assert.ok(result.archive);
  const zipEntries = entries(new Uint8Array(await result.archive.arrayBuffer()));
  for (const file of files) assert.deepEqual(zipEntries.get(file.path), print);
  const sources = new TextDecoder().decode(zipEntries.get('Sources.txt'));
  assert.match(sources, /© Pearson Education Ltd/);
  assert.match(sources, /Test archive: https:/);
  assert.match(sources, /Oct 2026 \(A\)/);
});

test('blocked sources are not retried and partial ZIP identifies missing links', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url.hostname);
    if (url.hostname === 'archive.test') return new Response('Rate limited', { status: 429 });
    return new Response(print);
  });
  const { files } = selection([published('2025', '01'), published('2026', '01')], '2025', '2026', 'both', true);
  files[2].url = 'https://other.test/qp.pdf';
  const result = await prepareBatch(files, [], new AbortController().signal, () => {});
  assert.deepEqual(calls, ['archive.test', 'other.test']);
  assert.equal(result.saved.length, 1);
  assert.equal(result.skipped.length, 3);
  const zipEntries = entries(new Uint8Array(await result.archive.arrayBuffer()));
  assert.match(new TextDecoder().decode(zipEntries.get('Sources.txt')), /Not included/);
});

test('non-PDF and CORS errors are not mislabeled as successful PDFs', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<html>Denied</html>'));
  const { files } = selection([published('2025', '01')], '2025', '2025', 'both', true);
  const result = await prepareBatch(files, [], new AbortController().signal, () => {});
  assert.equal(result.archive, null);
  assert.equal(result.skipped.length, 2);
  t.mock.restoreAll();
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async () => { attempts++; throw new TypeError('CORS'); });
  const cors = await prepareBatch(files, [], new AbortController().signal, () => {});
  assert.equal(cors.archive, null);
  assert.equal(cors.skipped.length, 2);
  assert.equal(attempts, 1);
});

test('cancellation stops the batch before any further source requests', async t => {
  const controller = new AbortController();
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async () => { attempts++; controller.abort(); throw new DOMException('Aborted', 'AbortError'); });
  const { files } = selection([published('2025', '01')], '2025', '2025', 'both', true);
  await assert.rejects(prepareBatch(files, [], controller.signal, () => {}), { name: 'AbortError' });
  assert.equal(attempts, 1);
});
