/* Every block has its own Markdown, and going there and back loses nothing (src/lib/papers/courseMarkdown.ts).
   Checks every lesson of every course in the registry, then the awkward cases a writer could hit.
   Run: node scripts/test-course-markdown.mjs */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { toMarkdown, fromMarkdown } from '../src/lib/papers/courseMarkdown.ts';

const trimText = (bs) => bs.map((b) => (b.type === 'text' ? { ...b, text: b.text.replace(/^\n+|\n+$/g, '') } : b));
function roundTrip(blocks, what) {
  const md = toMarkdown(blocks, (id) => `Title of ${id} | with a bar]`);
  const back = fromMarkdown(md);
  assert.deepEqual(back.problems, [], `${what}: problems\n${md}`);
  assert.deepEqual(back.blocks, trimText(blocks), `${what}: blocks differ\n${md}`);
  assert.equal(toMarkdown(back.blocks), toMarkdown(blocks), `${what}: Markdown differs the second time`);
}

let lessons = 0;
for (const subject of readdirSync('registry')) {
  const dir = join('registry', subject, 'courses');
  if (!existsSync(dir)) continue;
  for (const unit of readdirSync(dir)) {
    if (unit.endsWith('.json')) continue;
    for (const f of readdirSync(join(dir, unit))) {
      const course = JSON.parse(readFileSync(join(dir, unit, f), 'utf8'));
      for (const s of course.sections) for (const l of s.lessons) { roundTrip(l.blocks, `${unit}/${f} ${l.id}`); lessons++; }
    }
  }
}

const cases = {
  'every kind': [
    { type: 'heading', level: 2, text: 'Gradients $y = x^2$' },
    { type: 'text', text: 'One.\n\nTwo, with $$\\frac{a}{b}$$ and a list:\n\n- a\n- b' },
    { type: 'text', text: 'A second text block straight after.' },
    { type: 'heading', level: 3, text: 'Small' },
    { type: 'table', rows: [['$x$', '$|x|$'], ['a\\|b', 'c]d'], ['', 'e\\\\f']] },
    { type: 'resource', resource: 'r11-5' },
    { type: 'resource', link: { url: 'https://youtu.be/x?a=1|2', title: 'A | title]]', creator: 'Someone', kind: 'notes' } },
    { type: 'resource' },
    { type: 'lab', slug: 'graph', tab: 'derivative' },
    { type: 'lab', slug: 'graph' },
    { type: 'practice', points: ['P1.4.1', 'P1.4.2'] },
    { type: 'practice', points: [] },
    { type: 'paper', paper: 'WMA11_2025_10' },
    { type: 'quiz', questions: [
      { q: 'What is $2+2$?', options: ['3', '4'], answer: 1, why: 'Count.\n\nThen count again.' },
      { q: 'Line one\n> not a reason\n\n- [x] not an option\n? not a question', options: ['a', 'b', 'c'], answer: -1 },
      { q: '', options: ['', ''], answer: 0 },
    ] },
  ],
  'text that looks like blocks': [
    { type: 'text', text: '## not a heading\n+++\n| not | a table |\n![[not-a-video]]\n```quiz\n\\## already escaped\n\\\\+++' },
  ],
  'quiz first': [{ type: 'quiz', questions: [{ q: 'Q', options: ['a', 'b'], answer: 0 }] }],
};
for (const [what, bs] of Object.entries(cases)) roundTrip(bs, what);

// what a writer types by hand
const hand = fromMarkdown('# Too big\n\n#### Too small\n\n| a | b |\n| c |\n\n```quiz\n- [x] no question\n? Q\n- [x] a\n- [x] b\nstray\n```\n\n![[https://x.y|T|C|podcast]]');
assert.equal(hand.problems.length, 7, hand.problems.join('\n'));
assert.deepEqual(fromMarkdown('Just words.').blocks, [{ type: 'text', text: 'Just words.' }]);
assert.deepEqual(fromMarkdown('').blocks, []);
console.log(`PASS: ${lessons} course lessons and ${Object.keys(cases).length} edge cases go to Markdown and back unchanged; hand-typed mistakes are named`);
