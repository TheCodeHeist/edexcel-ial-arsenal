/* The on-screen maths keyboard's keys (#42). MathLive's own layouts are crowded with keys IAL students never press
   (∀, ∈, i, sets) and small keys to fit them; these four are built around what Edexcel Maths, Physics and Chemistry
   answers need, eight keys to a row so each is big enough for a thumb, with the cursor keys, delete and return in
   the same place on every page. Labels are plain text in the site's font where they can be; MathLive sets the rest.

   In `insert`, #@ is what's just before the cursor (so x then x² squares the x), #0 the selection, #? an empty slot. */
import type { VirtualKeyboardLayout, VirtualKeyboardKeycap } from 'mathlive';

type Key = string | Partial<VirtualKeyboardKeycap>;
const unit = (u: string, tex = `\\mathrm{${u}}`): Key => ({ label: u, insert: `\\,${tex}`, class: 'kb-unit', tooltip: `${u} (unit)` });
const word = (label: string, insert: string, tooltip = label, small = false): Key => ({ label, insert, class: small ? 'kb-word kb-small' : 'kb-word', tooltip });
/** the same last four keys on every page */
const MOVE: Key[] = [
  { label: '[left]', width: 1, class: 'kb-move' }, { label: '[right]', width: 1, class: 'kb-move' },
  // MathLive makes these one and a half keys wide; one keeps every page on the same eight-key grid
  { label: '[backspace]', width: 1, class: 'kb-move' }, { label: '[return]', width: 1, class: 'kb-go', tooltip: 'Put it in' },
];

const BASICS: VirtualKeyboardLayout = {
  id: 'ial-basics', label: '123', tooltip: 'Numbers, fractions, powers and roots', displayEditToolbar: false,
  rows: [
    ['x', 'y', '[7]', '[8]', '[9]', { latex: '\\div', class: 'kb-op' }, { latex: '\\frac{#@}{#?}', tooltip: 'Fraction' }, '\\sqrt{#0}'],
    ['[(]', '[)]', '[4]', '[5]', '[6]', { latex: '\\times', class: 'kb-op' }, { latex: '#@^{2}', tooltip: 'Squared' }, { latex: '#@^{#?}', tooltip: 'Power' }],
    ['=', ',', '[1]', '[2]', '[3]', { latex: '-', class: 'kb-op' }, { latex: '#@_{#?}', tooltip: 'Subscript' }, '\\pi'],
    ['[.]', '[0]', '\\pm', { latex: '+', class: 'kb-op' }, ...MOVE],
  ],
};

const FUNCTIONS: VirtualKeyboardLayout = {
  id: 'ial-functions', label: 'f(x)', tooltip: 'Trig, logs, calculus, vectors and matrices', displayEditToolbar: false,
  rows: [
    [word('sin', '\\sin'), word('cos', '\\cos'), word('tan', '\\tan'), word('ln', '\\ln'), word('log', '\\log'), 'e^{#?}', '\\left|#0\\right|', '\\sqrt[#?]{#0}'],
    [word('sin⁻¹', '\\sin^{-1}', 'sin⁻¹', true), word('cos⁻¹', '\\cos^{-1}', 'cos⁻¹', true), word('tan⁻¹', '\\tan^{-1}', 'tan⁻¹', true), { latex: '\\int_{#?}^{#?}', tooltip: 'Integral with limits' },
      { latex: '\\frac{\\mathrm{d}#?}{\\mathrm{d}x}', label: 'd/dx', class: 'kb-word', tooltip: 'Derivative' }, { latex: '\\sum_{#?}^{#?}', tooltip: 'Sum' },
      { insert: '\\binom{#?}{#?}', label: 'ⁿCᵣ', class: 'kb-word', tooltip: 'n choose r' }, { latex: '#@!', label: 'n!', class: 'kb-word', tooltip: 'Factorial' }],
    ['\\le', '\\ge', '\\ne', '\\approx', '\\propto', '\\to', '\\infty', { latex: '\\overline{#0}', tooltip: 'Mean (bar)' }],
    [{ insert: '\\begin{pmatrix}#?\\\\#?\\end{pmatrix}', label: '(x y)', class: 'kb-word kb-small', tooltip: 'Column vector' }, { insert: '\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}', label: '2×2', class: 'kb-word', tooltip: '2 × 2 matrix' },
      { latex: '\\mathbf{i}', tooltip: 'i unit vector' }, { latex: '\\mathbf{j}', tooltip: 'j unit vector' }, ...MOVE],
  ],
};

const GREEK_UNITS: VirtualKeyboardLayout = {
  id: 'ial-greek', label: 'αβ m', tooltip: 'Greek letters, units and standard form', displayEditToolbar: false,
  rows: [
    ['\\alpha', '\\beta', '\\theta', '\\lambda', '\\mu', '\\rho', '\\sigma', '\\omega'],
    ['\\Delta', '\\phi', '\\varepsilon', '\\Omega', { latex: '^\\circ', label: '°', class: 'kb-word', tooltip: 'Degrees' },
      { latex: '#@^{-1}', tooltip: 'To the power −1' }, { insert: '\\times10^{#?}', label: '×10ⁿ', class: 'kb-word', tooltip: 'Standard form' }, word('°C', '\\,^\\circ\\mathrm{C}', '°C (unit)')],
    [unit('m'), unit('s'), unit('kg'), unit('N'), unit('J'), unit('W'), unit('V'), unit('A')],
    [unit('mol'), unit('dm³', '\\mathrm{dm}^{3}'), unit('Pa'), unit('Hz'), ...MOVE],
  ],
};

/** The layouts, in the order the keyboard's tabs show them; MathLive's own letters keyboard is kept for words. */
export const LAYOUTS: (VirtualKeyboardLayout | 'alphabetic')[] = [BASICS, FUNCTIONS, GREEK_UNITS, 'alphabetic'];
