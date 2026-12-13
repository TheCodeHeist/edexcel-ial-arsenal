/* A typed answer, shown back as maths: students type "v^2 = u^2 + 2as", "3x10^8", "sqrt(2)/2", "theta >= 30" on any
   keyboard, and the preview under the box shows it set properly (KaTeX, via the Kernel renderer). Only what looks like
   maths is touched: words stay words, "m/s" stays a slash, and anything already inside $...$ or $$...$$ is left to
   the student.

   This is the one format a typed answer is kept in (docs/decisions.md): plain text, with LaTeX between dollar signs
   where the student (or the equation editor and symbol buttons) put it. Old answers typed before any of this are the
   same format with no dollar signs, so they still show and mark the same way.

   mathify() turns the text into Markdown with $...$ around the maths; hasMath() says whether there is any to show;
   forKernel() is what the marker sends, so Kernel reads the answer the way the student saw it set out. */

const GREEK = ['alpha', 'beta', 'gamma', 'delta', 'Delta', 'epsilon', 'theta', 'Theta', 'lambda', 'mu', 'pi', 'rho', 'sigma',
  'Sigma', 'tau', 'phi', 'Phi', 'omega', 'Omega', 'eta', 'nu', 'chi', 'psi', 'kappa', 'zeta', 'xi'];
const FUNCS = ['sin', 'cos', 'tan', 'ln', 'log', 'exp', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'sec', 'cosec', 'cot', 'lim'];
const OPS: [RegExp, string][] = [[/>=/g, '\\ge '], [/<=/g, '\\le '], [/!=/g, '\\ne '], [/\+-/g, '\\pm '], [/->/g, '\\to '], [/<->|<=>/g, '\\rightleftharpoons ']];
/* Units set upright after a number ("9.81 m s^-2", "0.1 mol dm^-3"). Single letters that are as often algebra as a
   unit (g for gravity, h for Planck, l, u) are left out: a wrong upright letter misleads more than a missing one. */
const UNITS = ['mol', 'kPa', 'MPa', 'Pa', 'kJ', 'MJ', 'J', 'kW', 'MW', 'W', 'kV', 'mV', 'V', 'mA', 'A', 'kN', 'N', 'kHz', 'MHz', 'Hz',
  'MeV', 'keV', 'eV', 'km', 'cm', 'mm', 'nm', 'μm', 'dm', 'ms', 'm', 's', 'kg', 'mg', 'min', 'K', 'C', 'T', 'F', 'Wb', 'rad',
  'kΩ', 'MΩ', 'Ω'];
const SUP: Record<string, string> = { '⁻': '-', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

const unitTok = new RegExp(`^(?:${UNITS.join('|')})(?:\\^\\(?-?\\d+\\)?|[⁻¹²³]+)?[,.]?$`);
const greek = new RegExp(`^(?:${GREEK.join('|')})$`);
/** A token that is maths by itself. */
const strong = (t: string) =>
  /[\^_*]|√|∫|Σ|π|[⁰¹²³⁴⁵⁶⁷⁸⁹]|sqrt\(|>=|<=|!=|\+-|->|\\[a-zA-Z]/.test(t) || greek.test(t) || /^\d+(?:\.\d+)?[x×]10\^/.test(t)
  || new RegExp(`^(?:${FUNCS.join('|')})\\(`).test(t);
/** A token that is maths next to other maths: numbers, single letters, operators, brackets, functions. */
const SHORT_WORDS = new Set(['is', 'so', 'as', 'at', 'by', 'be', 'it', 'an', 'or', 'if', 'we', 'on', 'of', 'to', 'in', 'do', 'no', 'up', 'my', 'me', 'he', 'us', 'am', 'a', 'I', 'A']);
const ABBREV = /^\(?(?:s\.f|d\.p|e\.g|i\.e|etc|approx)\.?\)?[,.;:]?$/i;
/* a word in brackets, "(answer)" or "(shown)", is a remark; state symbols like (aq) belong inside \ce{...} */
const weak = (t: string) => !ABBREV.test(t) && !/^\([a-zA-Z]{3,}\)[,.]?$/.test(t) && (
  /^[a-zA-Z]{1,2}[,.]?$/.test(t) && !SHORT_WORDS.has(t.replace(/[,.]$/, '')) ||
  /^[-+=×÷*/<>≤≥±≈∝()[\]{}.,]+$/.test(t) || /^\(?-?[\d.]+[a-zA-Z]{0,2}\)?[,.]?$/.test(t) || /^\(?[a-zA-Z]\)?[,.]?$/.test(t)
  || /^[\w.]*[()][\w.()+\-*/]*$/.test(t) && t.length <= 12 || /^[a-zA-Z\d.]{1,3}\/[a-zA-Z\d.]{1,3}[,.]?$/.test(t)
  || /^[\w.()]+(?:[=+\-*/<>][\w.()]+)+[,.]?$/.test(t) && t.length <= 16 || new RegExp(`^(?:${FUNCS.join('|')})\\b`).test(t)
  || unitTok.test(t));
const hasEq = (t: string) => /(^|[^<>!])=/.test(t);

/** Takes a run of maths tokens to LaTeX. */
export function toTex(src: string): string {
  let s = src;
  // superscript characters from the symbol buttons or a phone keyboard: x², m s⁻¹
  s = s.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^{${[...m].map((c) => SUP[c]).join('')}}`);
  for (const [re, to] of OPS) s = s.replace(re, to);
  s = s.replace(/∫/g, '\\int ').replace(/Σ/g, '\\sum ').replace(/π/g, '\\pi ').replace(/½/g, '\\tfrac{1}{2}');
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
  return units(s).trim();
}

/* After a number (or a power of ten), a run of units: upright, with a thin space before and between them. */
const UNIT = `(?:${UNITS.join('|')})(?:\\^\\{-?\\d+\\})?`;
const UNIT_RUN = new RegExp(`(?<=\\d|10\\^\\{-?\\d+\\})\\s+(${UNIT}(?:(?:\\s+|\\s*/\\s*)${UNIT})*)(?=$|[\\s,;)])`, 'g');
function units(s: string): string {
  return s.replace(UNIT_RUN, (_, run: string) => `\\,\\mathrm{${run.trim().replace(/\s*\/\s*/g, '/').replace(/\s+/g, '\\,')}}`);
}

function close(s: string, open: number): number {
  let d = 0;
  for (let i = open; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')' && --d === 0) return i; }
  return s.length;
}

const escapeMd = (t: string) => t.replace(/([\\`*_[\]#>|~])/g, '\\$1').replace(/^(\s*\d+)\./, '$1\\.');

/** `\ce{...}` typed without dollar signs (braces counted, so `\ce{[Cu(H2O)6]^{2+}}` stays whole) gets them. */
function wrapCe(line: string): string {
  let out = '', i = 0;
  for (let at = line.indexOf('\\ce{'); at >= 0; at = line.indexOf('\\ce{', i)) {
    let d = 0, j = at + 3;
    for (; j < line.length; j++) { if (line[j] === '{') d++; else if (line[j] === '}' && --d === 0) break; }
    out += `${line.slice(i, at)}$${line.slice(at, j + 1)}${j < line.length ? '' : '}'}$`;
    i = j + 1;
  }
  return out + line.slice(i);
}

/** The text as Markdown, with $...$ around what looks like maths. `md: false` leaves the words unescaped, for Kernel. */
export function mathify(text: string, { md = true }: { md?: boolean } = {}): string {
  // a $$...$$ block may run over several lines: it is the student's own, kept whole
  return text.split(/(\$\$[\s\S]+?\$\$)/).map((chunk, k) => (k % 2 ? chunk : lines(chunk, md))).join('');
}

function lines(chunk: string, md: boolean): string {
  const out = chunk.split('\n').map((raw) => {
    // the student's own $...$ (and \ce{...}) is kept as it is
    const parts = wrapCe(raw).split(/(\$[^$\n]+\$)/);
    return parts.map((part) => (part.startsWith('$') && part.endsWith('$') && part.length > 2 ? part : line1(part, md))).join('');
  });
  return align(out).join('\n');
}

/* Working set out one step per line, as on paper ("v^2 = u^2 + 2as", then "= 0 + 2(9.81)(5)", then "= 98.1"):
   two or more lines in a row that are each one equation become a single block, lined up at their first "=". */
function align(rows: string[]): string[] {
  const eq = rows.map((r) => {
    const m = /^\s*\$([^$]+)\$\s*$/.exec(r);
    return m && top(m[1]) >= 0 ? m[1].trim() : null;
  });
  const out: string[] = [];
  for (let i = 0; i < rows.length;) {
    let j = i;
    while (j < rows.length && eq[j] !== null) j++;
    if (j - i >= 2) {
      const body = eq.slice(i, j).map((t) => { const at = top(t!); return `${t!.slice(0, at).trim()} &= ${t!.slice(at + 1).trim()}`; });
      // a paragraph of its own: a line break after a display block would leave an empty line under it
      if (out.length && out[out.length - 1].trim()) out.push('');
      out.push(`$$\\begin{aligned} ${body.join(' \\\\ ')} \\end{aligned}$$`);
      if (j < rows.length && rows[j].trim()) out.push('');
      i = j;
    } else { out.push(rows[i]); i = Math.max(j, i + 1); }
  }
  return out;
}

/** Where the first "=" outside any braces is, or -1. */
function top(tex: string): number {
  let d = 0;
  for (let i = 0; i < tex.length; i++) {
    const c = tex[i];
    if (c === '{') d++; else if (c === '}') d--;
    else if (c === '=' && d === 0 && tex[i - 1] !== '\\') return i;
  }
  return -1;
}

function line1(line: string, md: boolean): string {
  const toks = line.split(/(\s+)/);   // keeps the spaces
  const words = toks.filter((_, i) => i % 2 === 0);
  const isMath = words.map((t) => !!t && strong(t));
  // "2." or "3)" starting a line is a list number, not maths
  const first = words.findIndex(Boolean);
  const list = first >= 0 && /^\d+[.)]$/.test(words[first]) ? first : -1;
  // an equals sign between maths-like words ("so v = 20", or "= 98.1" starting a line of working) starts a run too
  words.forEach((w, i) => {
    if (isMath[i] || !w || !hasEq(w) || !weak(w)) return;
    const right = words[i + 1] && weak(words[i + 1]), left = i === first || i === list + 1 || (words[i - 1] && weak(words[i - 1]) && i - 1 !== list);
    if ((right && left) || /\w.*=.*\w/.test(w)) isMath[i] = true;
  });
  // grow each run of maths over neighbouring numbers, letters and operators
  for (let grew = true; grew;) {
    grew = false;
    for (let i = 0; i < words.length; i++) {
      if (isMath[i] || i === list || !words[i] || !weak(words[i])) continue;
      const left = i > 0 && isMath[i - 1], right = i + 1 < words.length && isMath[i + 1];
      if (left || right) { isMath[i] = true; grew = true; }
    }
  }
  let out = '', run: string[] = [];
  const flush = () => {
    if (!run.length) return;
    // a bracket opened at the end of the maths and closed in the words ("9.9 m s^-1 (2 s.f.)") belongs to the words
    const tail: string[] = [];
    const open = (r: string[]) => r.join('').split('(').length - r.join('').split(')').length;
    while (run.length > 1 && open(run) > 0 && run[run.length - 1].startsWith('(')) tail.unshift(run.pop()!);
    const tex = toTex(run.join(' '));
    out += (tex ? `$${tex}$` : '') + (tail.length ? ` ${tail.map((w) => (md ? escapeMd(w) : w)).join(' ')}` : '');
    run = [];
  };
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
      out += space + (md ? escapeMd(w) : w);
    }
  });
  flush();
  return out;
}

/** Is there maths in it worth a preview? */
export const hasMath = (text: string) => /\$[^$]+\$/.test(mathify(text));

/** The typed answer as Kernel gets it: set out as the student saw it (LaTeX), and as typed when that differs. */
export function forKernel(text: string): string {
  const raw = text.trim().slice(0, 4000);
  const tex = mathify(raw, { md: false });
  if (tex === raw) return `Typed answer:\n"""\n${raw}\n"""`;
  return `Typed answer, with its maths in LaTeX exactly as the student saw it set out on screen:\n"""\n${tex}\n"""\n`
    + `The same answer as the student typed it:\n"""\n${raw}\n"""`;
}
