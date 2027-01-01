/* What the site's AI tools answer (src/lib/kernel/tools.ts, used by Kernel and by a browser's own AI through WebMCP)
   and what Graph Lab's analysis says, where they have been wrong before:
   - "moments" found momentum before the moment of a force;
   - current_page said the formula booklet was open on pages where it was closed;
   - a straight line was listed as its own asymptote.
   Reads the built site, so run it after a build: node scripts/test-kernel-tools.mjs. No network and no browser:
   GeoGebra's part is played by the answers the real one gives. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

// Node reads the site's TypeScript itself; it only needs telling that './data' means './data.ts'
registerHooks({
  resolve(name, context, next) {
    const file = /^\.\.?\//.test(name) && !/\.\w+$/.test(name) ? new URL(`${name}.ts`, context.parentURL) : null;
    return next(file && existsSync(file) ? file.href : name, context);
  },
});
const dist = (path) => readFileSync(fileURLToPath(new URL(`../dist${path}`, import.meta.url)), 'utf8');

/* ---------- searching topics, videos and quizzes ---------- */

globalThis.fetch = async (path) => new Response(dist(path));
const { runTool } = await import('../src/lib/kernel/tools.ts');
const quizzes = [];
const host = { setContext() {}, navigate() {}, note() {}, quiz: (q) => quizzes.push(q) };
const ask = async (tool, args) => (await runTool(tool, args, host)).text;
/** the spec points of a find_topic_questions answer, in order */
const topics = async (query, subject) => [...(await ask('find_topic_questions', { query, subject })).matchAll(/^- .* · (.*) \(spec ([^)]+)\)/gm)].map((m) => m[2]);

for (const query of ['moments', 'moment', 'Moments'])
  assert.deepEqual((await topics(query, 'physics')).slice(0, 2).sort(), ['15', '16'], `"${query}" should find the moment of a force and the principle of moments first`);
assert.deepEqual((await topics('moments', 'maths')).slice(0, 2).sort(), ['M1.6.1', 'M2.5.1']);
const momentum = await topics('momentum', 'physics');
assert.ok(['13', '14', '82', '83'].every((id) => momentum.slice(0, 4).includes(id)), `"momentum" found ${momentum}`);
// forms of a word still count, after the word itself
assert.ok((await topics('polymerisation', 'chemistry')).includes('5.8'), 'polymerisation should still find polymers');
assert.ok((await topics('capacitor', 'physics')).includes('100'), 'capacitor should still find capacitance');

const videos = (await ask('find_resources', { query: 'moments', subject: 'maths' })).split('\n').filter((l) => l.startsWith('- '));
assert.ok(videos.length && !/momentum/i.test(videos[0]), `videos on moments start with: ${videos[0]}`);

// a quiz takes its questions from the best matching topics only
const spec = new Map(JSON.parse(dist('/papers/physics/mock/WPH11.json')).questions.flatMap((q) => q.parts.map((p) => [`${q.paper}_${p.label}`, p.topics])));
await ask('start_quiz', { subject: 'physics', unit: 'WPH11', topic: 'moments', count: 20 });
assert.ok(quizzes[0]?.items.length, 'there should be a quiz on moments');
for (const { id } of quizzes[0].items) assert.ok(spec.get(id).some((t) => t === '15' || t === '16'), `${id} is not on moments`);

/* ---------- whether the booklet is open ---------- */

const { bookletOpen } = await import('../src/lib/kernel/view.ts');
const { document } = new JSDOM(dist('/index.html')).window;
const box = document.querySelector('.db-modal');
assert.ok(box, 'the home page no longer has the booklet\'s empty box, so this test has nothing to check');
assert.equal(bookletOpen(document), false, 'closed: the box is there, but the dialog is not open');
box.closest('dialog').setAttribute('open', '');
assert.equal(bookletOpen(document), true, 'open as a pop-up');
const docked = new JSDOM('<div class="db-modal db-dock"></div><dialog><div class="db-modal"></div></dialog>').window.document;
assert.equal(bookletOpen(docked), true, 'docked beside the page');
docked.querySelector('.db-dock').classList.add('db-tucked');
assert.equal(bookletOpen(docked), false, 'docked, but hidden');

/* ---------- asymptotes ---------- */

const { GeoGebraEngine } = await import('../src/sims/graph/geogebra.ts');
// what GeoGebra answers for each; '?' is its "undefined"
const CURVES = {
  g: { cmd: 'g(x) = -5x + 6', Degree: 1, Asymptote: '{y = -5x + 6}' },
  k: { cmd: 'k(x) = 3', Degree: 0, Asymptote: '{y = 3}' },
  r: { cmd: 'r(x) = 1 / (2x - 1)', Degree: '?', Asymptote: '{y = 0, x = 0.5}' },
};
const values = new Map();
const api = {
  evalCommandGetLabels(cmd) {
    const m = /^(\w+) = (Degree|Asymptote)\((\w)\)$/.exec(cmd);
    if (!m) return null;
    values.set(m[1], CURVES[m[3]][m[2]]);
    return m[1];
  },
  isDefined: (l) => values.has(l) && values.get(l) !== '?',
  getValue: (l) => (typeof values.get(l) === 'number' ? values.get(l) : NaN),
  getValueString: (l) => `${l} = ${values.get(l)}`,
  deleteObject: (l) => values.delete(l),
  getObjectType: () => 'list', setVisible() {}, getXML: () => '',
};
const engine = new GeoGebraEngine();
Object.assign(engine, {
  api, _ready: true,
  objects: Object.entries(CURVES).map(([id, { cmd }]) => ({ id, cmd, ggbLabels: [id], type: 'function', valueString: cmd, color: '', visible: true })),
});
const found = Object.fromEntries(engine.analyze().features.map((f) => [f.ggbLabel, f.asymptotes]));
assert.deepEqual(found, { g: [], k: [], r: ['y = 0', 'x = 0.5'] });
assert.equal(values.size, 0, 'the working objects are cleared away');

console.log('PASS: topic search, videos and quizzes on "moments"; the booklet open, closed, docked and hidden; asymptotes');
