/* src/data/whats-new.md is written by hand, so this checks that its reader takes what it should, and explains what it
   shouldn't. Run it after changing the reader: node scripts/test-whats-new.mjs (Node 24 reads the TypeScript itself). */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { compare, forDevice, isBig, parseWhatsNew } from '../src/lib/whatsNew/parse.ts';

const real = parseWhatsNew(await readFile(new URL('../src/data/whats-new.md', import.meta.url), 'utf8'));
assert.ok(real.length >= 2);
for (const d of ['phone', 'tablet', 'desktop']) assert.ok(forDevice(real, d).length, `${d} has something to show`);

const head = '## 2.1 | 2027-01-02 | Title';
const one = (line) => parseWhatsNew(`${head}\n${line}`)[0].changes[0];
assert.deepEqual(one('- New (phones, tablets): **Bar.** Go [here](/maths/) now'), { kind: 'New', devices: ['phone', 'tablet'],
  bits: [{ text: 'Bar.', bold: true }, { text: ' Go ' }, { text: 'here', href: '/maths/' }, { text: ' now' }] });
assert.equal(forDevice(parseWhatsNew(`${head}\n- New (phones): x`), 'desktop').length, 0);

const bad = (md, why) => assert.throws(() => parseWhatsNew(md), why);
bad(`${head}\n- Added: x`, /line 2: a change looks like/);
bad(`<!--\na\n-->\n${head}\n- New (watches): x`, /line 5: "watches" isn't a device/);
bad(`${head}\n- New: [x](https://example.com)`, /has to go to a page of the site/);
bad(`${head}\n- New: [x](//example.com)`, /has to go to a page of the site/);
bad(`${head}\n- New: **x`, /opened and not closed/);
bad('- New: x', /under a version heading/);
bad('## 2.1 | 2027-02-30 | T\n- New: x', /isn't a real date/);
bad(`${head}\n- New: x\n## 2.2 | 2027-01-03 | T\n- New: y`, /newest version goes first/);
bad(head, /no changes/);
bad('', /no versions/);

assert.ok(compare('2.10', '2.9') > 0);
assert.ok(compare('2.1', '2.1.0') === 0);
assert.ok(isBig(null, '2.1') && isBig('2.0', '2.1') && isBig('2.1.3', '3.0'));
assert.ok(!isBig('2.1', '2.1.1') && !isBig('2.1', '2.1'));
console.log('PASS: what\'s new reads, sorts, filters by device and explains mistakes');
