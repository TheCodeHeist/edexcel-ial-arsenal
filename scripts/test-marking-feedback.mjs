/* The maths in Kernel's marking feedback (src/lib/papers/marker.ts). The model replies in JSON but often writes LaTeX
   with one backslash, and JSON then takes the start of a command as an escape: "\frac" became a form feed and "rac",
   "\neq" a line break and "eq", and "\sqrt" made the whole reply unreadable, so the marks were lost too.
   This marks an answer with the real marker, with only the AI's reply played back. No network, browser or build:
   node scripts/test-marking-feedback.mjs (Node 24 reads the TypeScript itself). */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

let reply = '';
globalThis.markingReply = () => reply;
const stubs = {
  '../ai': 'export const ask = async () => globalThis.markingReply(); export const getAI = () => ({ provider: "gemini" });',
  './ink': 'export const inkPicture = async () => null;',
  './photo': 'export const photoBlob = async () => null;',
  './typedMath': 'export const forKernel = (t) => t;',
  './solve.svelte': 'export const answered = () => true, parts = new Map(), setResult = () => {}, solve = {}, whenOnline = () => {};',
};
registerHooks({
  resolve(name, context, next) {
    if (stubs[name]) return { url: `data:text/javascript,${encodeURIComponent(stubs[name])}`, shortCircuit: true };
    return next(name === './texJson' ? './texJson.ts' : name, context);
  },
});
const { markQuestion } = await import('../src/lib/papers/marker.ts');

const item = (label, marks = 3) => ({
  info: { key: label, label, marks, kind: 'written', over: [], ctx: { title: 'Q1', qp: [], ms: [] } },
  answer: { text: 'x' },
});
/** What the student gets when the model's reply is exactly `raw`. */
const mark = async (raw, items = [item('(b)')]) => { reply = raw; return markQuestion(items); };
/** The feedback the student gets when the model puts `inner` between the quotes, as it stands. */
const feedback = async (inner) => {
  const [m] = await mark(`{"parts":[{"label":"(b)","marks":2,"feedback":"${inner}"}]}`);
  assert.equal(m.got, 2, `the mark was lost: ${inner}`);
  return m.feedback;
};
const r = String.raw;

/* ---------- one backslash: the student sees the command, not its leftovers ---------- */

for (const text of [
  r`M1: $\frac{3}{2}$ is right.`,
  r`$x \times 10^{3}$, $\theta = \tan^{-1}(2)$, $\text{rate} \to 0$, $t \therefore$`,
  r`$\beta$, $\bar{x}$, $\binom{5}{2}$`,
  r`$\rho g h$, $\left(\frac{1}{2}\right)$, $A \rightarrow B$`,
  r`$E = h\nu$, $x \neq 3$, $\nabla$, $x \notin A$`,
  r`$\sqrt{2}$, $\alpha + \pi$, $5\,\mathrm{m\,s^{-1}}$, $\{1, 2\}$, 50\%, $\underline{v}$, $\ce{H2O}$`,
  r`So \(x = \frac{1}{2}\) and \[\int_0^1 x \, dx \neq \nu\]`,
  r`$$\begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}$$ and $$\begin{aligned} x &= 1 \\[2pt] &= \frac{a}{b} \\\frac{c}{d} \end{aligned}$$`,
]) assert.equal(await feedback(text), text);

/* ---------- already escaped: exactly what JSON says ---------- */

for (const text of [
  'M1 for $\\frac{3}{2}$ and $x \\times 10^3$, $\\neq$, $\\nu$, $\\sqrt{2}$, 50\\%.',
  'Two lines:\n\n- M1: $\\theta$\n- A0: $\\begin{pmatrix} 1 \\\\ 2 \\end{pmatrix}$',
  '$$\nu = 5 + \\frac{1}{2}\n$$',            // a display line that starts with the letter u, not the Greek nu
  'A C:\\temp "quoted" / slashed\tand tabbed \\ back',
]) {
  const whole = JSON.stringify({ parts: [{ label: '(b)', marks: 2, feedback: text }] });
  assert.equal((await mark(whole))[0].feedback, text);
}

/* ---------- words, line breaks, quotes ---------- */

assert.equal(await feedback(r`You earned M1.\nYou lost A1.\n\nnot enough working.\nu = 5 was right.\n- \"g\" is 9.81`),
  'You earned M1.\nYou lost A1.\n\nnot enough working.\nu = 5 was right.\n- "g" is 9.81');
assert.equal(await feedback(r`M1\tA1\r\nDone: 20\u00b0C and\/or 30 \u2212 5`), 'M1\tA1\r\nDone: 20°C and/or 30 − 5');
// real line breaks beside commands with one backslash, in and out of display maths
assert.equal(await feedback(r`M1: $\frac{1}{2}$\nnext, $x \neq 3$\neq. 2 is wrong\n$$\nx = \frac{1}{2}\n$$\nThen stop.`),
  'M1: $\\frac{1}{2}$\nnext, $x \\neq 3$\neq. 2 is wrong\n$$\nx = \\frac{1}{2}\n$$\nThen stop.');
// some commands doubled, some not
assert.equal(await feedback(r`$\\frac{1}{2} \times \\sqrt{3} \neq \pi$`), r`$\frac{1}{2} \times \sqrt{3} \neq \pi$`);
// a dollar sign that is money, then a line starting with a letter
assert.equal(await feedback(r`It costs \$5, or $6.\nu is the initial speed, so $x \neq 3$.`),
  'It costs \\$5, or $6.\nu is the initial speed, so $x \\neq 3$.');

/* ---------- the rest of the reply ---------- */

const two = await mark('```json\n' + r`{"parts":[{"label":"(a)","marks":1,"feedback":"$\sqrt{2}$"},{"label":"(b)","marks":9,"feedback":"$\frac{1}{2}$"}]}` + '\n```', [item('(a)', 1), item('(b)')]);
assert.deepEqual(two.map((m) => [m.key, m.got, m.feedback]), [['(a)', 1, r`$\sqrt{2}$`], ['(b)', 3, r`$\frac{1}{2}$`]]);
assert.deepEqual((await mark(r`I'd give this 2/3: $\frac{1}{2}$ is missing.`)).map((m) => [m.got, m.feedback]), [[2, r`I'd give this 2/3: $\frac{1}{2}$ is missing.`]]);
await assert.rejects(mark('Sorry, no.'), /didn't give a mark/);

console.log('PASS: the maths, line breaks and quotes in marking feedback come through as Kernel wrote them');
