/* A typed answer, shown back as maths: students type "v^2 = u^2 + 2as", "3x10^8", "sqrt(2)/2", "theta >= 30" on any
   keyboard, and the preview under the box shows it set properly (KaTeX, via the Kernel renderer). Only what looks like
   maths is touched: words stay words, "m/s" stays a slash, and anything already inside $...$ is left to the student.

   mathify() turns the text into Markdown with $...$ around the maths; hasMath() says whether there is any to show. */

const GREEK = ['alpha', 'beta', 'gamma', 'delta', 'Delta', 'epsilon', 'theta', 'Theta', 'lambda', 'mu', 'pi', 'rho', 'sigma',
  'Sigma', 'tau', 'phi', 'Phi', 'omega', 'Omega', 'eta', 'nu', 'chi', 'psi', 'kappa', 'zeta', 'xi'];
const FUNCS = ['sin', 'cos', 'tan', 'ln', 'log', 'exp', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'sec', 'cosec', 'cot', 'lim'];
const OPS: [RegExp, string][] = [[/>=/g, '\\ge '], [/<=/g, '\\le '], [/!=/g, '\\ne '], [/\+-/g, '\\pm '], [/->/g, '\\to '], [/<->|<=>/g, '\\rightleftharpoons ']];

const greek = new RegExp(`^(?:${GREEK.join('|')})$`);
/** A token that is maths by itself. */
const strong = (t: string) =>
  /[\^_*]|√|sqrt\(|>=|<=|!=|\+-|->/.test(t) || greek.test(t) || /^\d+(?:\.\d+)?[x×]10\^/.test(t)
  || new RegExp(`^(?:${FUNCS.join('|')})\\(`).test(t);
/** A token that is maths next to other maths: numbers, single letters, operators, brackets, functions. */
const SHORT_WORDS = new Set(['is', 'so', 'as', 'at', 'by', 'be', 'it', 'an', 'or', 'if', 'we', 'on', 'of', 'to', 'in', 'do', 'no', 'up', 'my', 'me', 'he', 'us', 'am', 'a', 'I', 'A']);
const weak = (t: string) =>
  /^[a-zA-Z]{1,2}[,.]?$/.test(t) && !SHORT_WORDS.has(t.replace(/[,.]$/, '')) ||
  /^[-+=×÷*/<>≤≥±≈∝()[\]{}.,]+$/.test(t) || /^\(?-?[\d.]+[a-zA-Z]{0,2}\)?[,.]?$/.test(t) || /^\(?[a-zA-Z]\)?[,.]?$/.test(t)
  || /^[\w.]*[()][\w.()+\-*/]*$/.test(t) && t.length <= 12 || /^[a-zA-Z\d.]{1,3}\/[a-zA-Z\d.]{1,3}[,.]?$/.test(t) || new RegExp(`^(?:${FUNCS.join('|')})\\b`).test(t);

/** Takes a run of maths tokens to LaTeX. */
export function toTex(src: string): string {
  let s = src;
  for (const [re, to] of OPS) s = s.replace(re, to);
  s = s.replace(/(\d)\s*[x×]\s*10\^/g, '$1\\times 10^');
  // "2 x 9.81" (spaced) is times; "2x" on its own is algebra
  for (let k = 0; k < 2; k++) s = s.replace(/([\d.)])\s+[x×]\s+([\d.(])/g, '$1 \\times $2');
  s = s.replace(/×/g, '\\times ');
  s = s.replace(/(^|[^\\a-zA-Z])sqrt\s*\(/g, '$1√(');
  // √(...) and √x
  for (let guard = 0; s.includes('√') && guard < 20; guard++) {
    const i = s.indexOf('√');
    if (s[i + 1] === '(') {
      const j = close(s, i + 1);
      s = `${s.slice(0, i)}\\sqrt{${s.slice(i + 2, j)}}${s.slice(j + 1)}`;
    } else {
      const m = /^[\w.]+/.exec(s.slice(i + 1));
      s = `${s.slice(0, i)}\\sqrt{${m?.[0] ?? ''}}${s.slice(i + 1 + (m?.[0].length ?? 0))}`;
    }
  }
  // (a)/(b) → a fraction; a bare slash stays a slash
  s = s.replace(/\(([^()]+)\)\s*\/\s*\(([^()]+)\)/g, '\\frac{$1}{$2}');
  // ^ and _ : a bracketed group, or a signed number or word
  for (let guard = 0; guard < 30; guard++) {
    const m = /[\^_]\s*\(/.exec(s);
    if (!m) break;
    const open = m.index + m[0].length - 1, j = close(s, open);
    s = `${s.slice(0, m.index + 1)}{${s.slice(open + 1, j)}}${s.slice(j + 1)}`;
  }
  s = s.replace(/([\^_])\s*(-?[\w.]+)/g, (_, op: string, v: string) => `${op}{${v}}`);
  s = s.replace(/\*/g, '\\times ').replace(/÷/g, '\\div ');
  s = s.replace(new RegExp(`(?<![\\\\a-zA-Z])(${GREEK.join('|')})(?![a-zA-Z])`, 'g'), '\\$1 ');
  s = s.replace(new RegExp(`(?<![\\\\a-zA-Z])(${FUNCS.join('|')})(?![a-zA-Z])`, 'g'), (f) => (f === 'cosec' ? '\\operatorname{cosec}' : `\\${f}`));
  return s.trim();
}

function close(s: string, open: number): number {
  let d = 0;
  for (let i = open; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')' && --d === 0) return i; }
  return s.length;
}

const escapeMd = (t: string) => t.replace(/([\\`*_[\]#>|~])/g, '\\$1').replace(/^(\s*\d+)\./, '$1\\.');

/** The text as Markdown, with $...$ around what looks like maths. */
export function mathify(text: string): string {
  return text.split('\n').map((line) => {
    // the student's own $...$ is kept as it is
    const parts = line.split(/(\$[^$]+\$)/);
    return parts.map((part) => (part.startsWith('$') && part.endsWith('$') && part.length > 2 ? part : line1(part))).join('');
  }).join('\n');
}

function line1(line: string): string {
  const toks = line.split(/(\s+)/);   // keeps the spaces
  const words = toks.filter((_, i) => i % 2 === 0);
  const isMath = words.map((t) => !!t && strong(t));
  // grow each run of maths over neighbouring numbers, letters and operators
  for (let grew = true; grew;) {
    grew = false;
    for (let i = 0; i < words.length; i++) {
      if (isMath[i] || !words[i] || !weak(words[i])) continue;
      const left = i > 0 && isMath[i - 1], right = i + 1 < words.length && isMath[i + 1];
      if (left || right) { isMath[i] = true; grew = true; }
    }
  }
  let out = '', run: string[] = [];
  const flush = () => { if (run.length) { const tex = toTex(run.join(' ')); out += tex ? `$${tex}$` : ''; run = []; } };
  words.forEach((w, i) => {
    const space = toks[2 * i - 1] ?? '';
    if (isMath[i]) {
      // trailing punctuation belongs to the sentence, not the maths
      const m = /^(.*?)([.,;:!?]*)$/.exec(w)!;
      if (!run.length) out += space;
      run.push(m[1]);
      if (m[2]) { flush(); out += m[2]; }
    } else {
      flush();
      out += space + escapeMd(w);
    }
  });
  flush();
  return out;
}

/** Is there maths in it worth a preview? */
export const hasMath = (text: string) => /\$[^$]+\$/.test(text) || text.split(/\s+/).some((t) => t && strong(t));
