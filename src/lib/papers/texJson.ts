/* Reads JSON a model wrote with LaTeX inside its strings. JSON wants every backslash doubled ("\\frac"), and models
   often forget. Plain JSON.parse then either gives up on the whole reply ("\sqrt" isn't a JSON escape) or quietly
   turns the start of the command into a control character: "\frac" is a form feed and "rac", "\times" a tab and "imes".

   parseTexJson() doubles the backslashes that were meant as LaTeX, and leaves the real escapes alone: \" \\ \/, the
   \u00b0 kind, and the line breaks and tabs between words. Text that was escaped properly comes out as JSON.parse
   gives it. */

/* \n and \t are the only escapes that feedback really uses in front of a letter ("\nYou lost A1"), so they count as
   LaTeX only when they start one of these commands. */
const T = new Set(['tan', 'tanh', 'tau', 'tag', 'tbinom', 'text', 'textbf', 'textit', 'textrm', 'textstyle', 'textsf', 'texttt',
  'textnormal', 'textsuperscript', 'textsubscript', 'tfrac', 'therefore', 'theta', 'thickapprox', 'thicksim', 'thinspace', 'tilde',
  'times', 'tiny', 'to', 'top', 'triangle', 'triangledown', 'triangleleft', 'trianglelefteq', 'triangleq', 'triangleright',
  'trianglerighteq', 'twoheadrightarrow']);
const N = new Set(['nabla', 'natural', 'ncong', 'ne', 'nearrow', 'neg', 'neq', 'nexists', 'ngeq', 'ngtr', 'ni', 'nleftarrow', 'nleq',
  'nless', 'nmid', 'nolimits', 'nonumber', 'not', 'notin', 'nparallel', 'nprec', 'nrightarrow', 'nRightarrow', 'nsim', 'nsubseteq',
  'nsucc', 'nu', 'nwarrow']);
/** Commands whose backslash was doubled as JSON asks. */
const DOUBLED = /(?<!\\)\\\\[A-Za-z]{2}/;
/** Maths between single dollars, as render.ts finds it, so that the dollar sign of a price doesn't open any. */
const INLINE = /^\$(?=\S)[^$"`]+(?<=\S)\$(?!\d)/;

export function parseTexJson(json: string): unknown {
  return JSON.parse(doubleTex(json));
}

function doubleTex(s: string): string {
  const careful = DOUBLED.test(s);
  let out = '';
  let math: '' | 'inline' | 'display' = '';   // the kind of maths this spot is in, as render.ts will see it
  let env = 0;                                // how many \begin{...} written with one backslash are open
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (c !== '\\') {
      if (c === '"') { math = ''; env = 0; }  // the end or the start of a string
      else if (c === '$') {
        const two: boolean = s[i + 1] === '$' && math !== 'inline';
        math = math ? '' : two ? 'display' : INLINE.test(s.slice(i)) ? 'inline' : '';
        if (two) { out += c; i++; }
      }
      out += c; i++;
      continue;
    }
    const d = s[i + 1] ?? '';
    const word = /^[A-Za-z]*/.exec(s.slice(i + 1, i + 30))![0];
    if (d === '\\') {
      const next = s[i + 2] ?? '';
      // inside a matrix whose \begin had one backslash, two of them are LaTeX's new row, not JSON's one backslash
      if (env && !/^(?:\\\\|[A-Za-z]{2})/.test(s.slice(i + 2, i + 4))) { out += '\\\\\\\\'; i += 2; continue; }
      if (!env) math = delimiter(next, math);
      // a doubled backslash in front of $ makes it a dollar sign, not the start of maths
      const keep = next === '$' ? 3 : 2;
      out += s.slice(i, i + keep); i += keep;
      continue;
    }
    if (isTex(s, i, d, word, math, careful)) {
      out += '\\\\'; i++;
      if (word === 'begin') env++;
      else if (word === 'end') env = Math.max(0, env - 1);
      else if (!word) { math = delimiter(d, math); if (d === '$') { out += d; i++; } }
      continue;
    }
    // a line break ends maths between single dollars: the renderer doesn't look past it
    if (d === 'n' && math === 'inline') math = '';
    out += s.slice(i, i + 2); i += 2;
  }
  return out;
}

/** Is the single backslash at `i` the start of LaTeX, rather than a JSON escape? */
function isTex(s: string, i: number, d: string, word: string, math: string, careful: boolean): boolean {
  if (d === '"' || d === '/' || d === '') return false;
  if (d === 'u') return !/^[\da-f]{4}$/i.test(s.slice(i + 2, i + 6));
  // nobody writes a backspace, a form feed or a lone carriage return in feedback: \beta, \frac, \rho
  if (d === 'b' || d === 'f' || d === 'r') return word.length > 1;
  if (d === 't') return T.has(word);
  /* "\nu" is also a new line that starts with the letter u. Outside maths it is always the new line; between single
     dollars, which can't hold one, always the command; in a display block, the new line if the reply doubles its
     other backslashes. */
  if (d === 'n') return N.has(word) && (math === 'inline' || (math === 'display' && !careful));
  return true;
}

/** The maths a \( \) \[ \] opens or closes. */
function delimiter(d: string, math: '' | 'inline' | 'display'): '' | 'inline' | 'display' {
  if (d === '(') return math || 'inline';
  if (d === '[') return math || 'display';
  return d === ')' || d === ']' ? '' : math;
}
