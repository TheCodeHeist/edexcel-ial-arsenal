/* The question bank's query language: a small, SQL-like filter and sort over every part of every checked question.

     unit in (WPH14, WPH15) and year >= 2020 and kind = calc and marks >= 3 order by year desc, marks
     topic ~ "momentum" and not variant = A
     kind:draw (topic = 4.* or synoptic) order by random
     "terminal velocity" level = AS

   A condition is tested on each part; a question matches when any of its parts does, and the parts that matched
   are the ones shown in 'parts' mode. Question-level fields (unit, year, q, qmarks …) are the same for all of a
   question's parts, and 'qkind' / 'qtopic' let a condition look at the whole question.

   Grammar (keywords in any case):
     query   := expr? ('order' 'by' key (',' key)*)?
     expr    := term ('or' term)*
     term    := factor (('and')? factor)*              juxtaposition means 'and'
     factor  := ('not' | '-') factor | '(' expr ')' | cond | bare
     cond    := field op value | field 'in' '(' value (',' value)* ')' | field 'between' value 'and' value
     op      := = | : | != | <> | < | <= | > | >= | ~ | !~
     value   := word | "string" | 'string' | /regex/ | n..m (a number range)
     bare    := a boolean field ('synoptic') or any other word or string, which searches the question text
     key     := field ('asc' | 'desc')?

   Set-valued fields (topic, group …) match when any element does; '!=' and '!~' when none does. '=' takes
   wildcards: unit = WPH1* . '~' means 'contains' (or a /regex/). Strings compare ignoring case. */
import type { Bank, BankPart, BankQuestion, BankPaper } from './bank';
import { levelOf } from './bank';

/* ---- fields ---- */

type Kind = 'str' | 'num' | 'set' | 'bool' | 'text' | 'topic' | 'month';

export interface Row { q: BankQuestion; paper: BankPaper; part: BankPart; qi: number; pi: number }

interface Ctx { bank: Bank; text?: string[][] }

interface Field {
  name: string;
  aliases?: string[];
  kind: Kind;
  help: string;
  /** example values, shown in the reference */
  eg?: string;
  get: (r: Row, c: Ctx) => unknown;
  /** sortable, and how (a question-level value unless noted) */
  sort?: boolean;
  values?: string[];
}

const MONTHS: Record<string, string> = {
  jan: '01', january: '01', '1': '01', '01': '01',
  jun: '06', june: '06', may: '06', '6': '06', '06': '06',
  oct: '10', october: '10', nov: '10', '10': '10',
};

const KINDS = ['mcq', 'calc', 'short', 'draw', 'extended'];

export const FIELDS: Field[] = [
  { name: 'unit', aliases: ['u'], kind: 'str', help: 'unit code', eg: 'WPH14, WMA1*', get: (r) => r.paper.unit, sort: true },
  { name: 'level', kind: 'str', help: 'AS or A2', eg: 'AS', values: ['AS', 'A2'], get: (r) => levelOf(r.paper.unit) ?? '', sort: true },
  { name: 'paper', kind: 'str', help: 'paper id', eg: 'WPH14_2023_06', get: (r) => r.paper.id, sort: true },
  { name: 'year', aliases: ['y'], kind: 'num', help: 'year of the series', eg: '2023, 2019..2022', get: (r) => Number(r.paper.series.slice(0, 4)), sort: true },
  { name: 'month', aliases: ['series', 'session'], kind: 'month', help: 'series month', eg: 'jan, jun, oct', get: (r) => r.paper.series.slice(5), sort: true },
  { name: 'variant', kind: 'str', help: "'A' for Pearson's second paper of a series, 'main' otherwise", eg: 'A, main', values: ['A', 'main'], get: (r) => r.paper.variant ?? 'main' },
  { name: 'date', kind: 'num', help: 'the series as a number, year then month (sorting)', eg: '202306', get: (r) => Number(r.paper.series.replace('-', '')), sort: true },
  { name: 'q', aliases: ['question', 'number'], kind: 'num', help: 'question number on its paper', eg: '1..10', get: (r) => r.q.n, sort: true },
  { name: 'qmarks', kind: 'num', help: "the whole question's marks", eg: '>= 10', get: (r) => r.q.m, sort: true },
  { name: 'parts', kind: 'num', help: 'how many parts the question has', eg: '1', get: (r) => r.q.parts.length, sort: true },
  { name: 'part', aliases: ['label'], kind: 'str', help: "the part's label", eg: '"*13(b)", 13(a)*', get: (r) => r.part.l },
  { name: 'marks', aliases: ['m'], kind: 'num', help: "the part's marks", eg: '3, 4..6', get: (r) => r.part.m, sort: true },
  { name: 'kind', aliases: ['type'], kind: 'str', help: 'question type of the part', eg: KINDS.join(', '), values: KINDS, get: (r) => r.part.k, sort: true },
  { name: 'qkind', aliases: ['qtype'], kind: 'set', help: 'types of any part of the question', eg: 'draw', values: KINDS, get: (r) => r.q.parts.map((p) => p.k) },
  { name: 'answer', kind: 'str', help: 'multiple-choice key', eg: 'B', values: ['A', 'B', 'C', 'D'], get: (r) => r.part.a ?? '' },
  { name: 'topic', aliases: ['t', 'spec'], kind: 'topic', help: "the part's spec points: id with '=', name or wording with '~'", eg: '106, 4.*, ~"momentum"', get: (r) => r.part.t, sort: true },
  { name: 'qtopic', kind: 'topic', help: 'spec points of any part of the question', eg: '~"capacitor"', get: (r) => r.q.parts.flatMap((p) => p.t) },
  { name: 'group', aliases: ['heading'], kind: 'set', help: "the spec headings of the part's points", eg: '4.4, P1.*', get: (r, c) => r.part.t.map((i) => c.bank.topics[i].group) },
  { name: 'topicunit', kind: 'set', help: "the units whose spec lists the part's points", eg: 'WPH12', get: (r, c) => r.part.t.map((i) => c.bank.topics[i].unit) },
  { name: 'tags', kind: 'num', help: 'how many spec points the part is tagged with', eg: '0', get: (r) => r.part.t.length },
  { name: 'core', aliases: ['cp'], kind: 'set', help: 'core practical numbers the part is tagged with', eg: '5', get: (r, c) => r.part.t.map((i) => c.bank.topics[i].core).filter((x) => x !== undefined).map(String) },
  { name: 'synoptic', kind: 'bool', help: "tests a point from another unit's spec", get: (r, c) => r.part.t.some((i) => c.bank.topics[i].unit !== r.paper.unit) },
  { name: 'skill', aliases: ['practical'], kind: 'bool', help: 'tagged with a practical skill', get: (r, c) => r.part.t.some((i) => c.bank.topics[i].skill) },
  { name: 'note', kind: 'bool', help: 'the question has a note for students', get: (r) => !!r.q.note },
  { name: 'checked', kind: 'str', help: "who checked the crops: 'human', or 'machine' (the AI reader)", eg: 'human', values: ['human', 'machine'], get: (r) => r.q.c },
  { name: 'tagged', aliases: ['tagstatus'], kind: 'str', help: "who checked the topics: 'suggested', 'audited' or 'reviewed'", eg: 'audited', values: ['suggested', 'audited', 'reviewed'], get: (r) => r.part.s },
  { name: 'text', kind: 'text', help: "the part's printed words (equations come out mangled)", eg: '~"terminal velocity", ~/half.?life/', get: (r, c) => c.text?.[r.qi]?.[r.pi] ?? '' },
  { name: 'random', kind: 'num', help: 'shuffle (sorting only)', get: () => 0, sort: true },
];

const BY_NAME = new Map<string, Field>();
for (const f of FIELDS) for (const n of [f.name, ...(f.aliases ?? [])]) BY_NAME.set(n, f);

export class QueryError extends Error {
  pos: number;
  constructor(message: string, pos: number) { super(message); this.pos = pos; }
}

/* ---- tokens ---- */

type Tok =
  | { t: 'word'; v: string; pos: number }
  | { t: 'str'; v: string; pos: number }
  | { t: 're'; v: RegExp; pos: number }
  | { t: 'op'; v: string; pos: number }
  | { t: 'punct'; v: '(' | ')' | ','; pos: number }
  | { t: 'end'; pos: number };

const OPS = ['!=', '<>', '<=', '>=', '!~', '=', ':', '<', '>', '~'];

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    const pos = i;
    if (ch === '(' || ch === ')' || ch === ',') { out.push({ t: 'punct', v: ch, pos }); i++; continue; }
    if (ch === '"' || ch === "'" || ch === '“' || ch === '‘') {
      const close = ch === '“' ? '”' : ch === '‘' ? '’' : ch;
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== close && !(ch === '“' && src[j] === '"')) {
        if (src[j] === '\\' && j + 1 < src.length) j++;
        s += src[j++];
      }
      if (j >= src.length) throw new QueryError('This quote is never closed', pos);
      out.push({ t: 'str', v: s, pos }); i = j + 1; continue;
    }
    const prev = out[out.length - 1];
    if (ch === '/' && prev?.t === 'op') {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== '/') { if (src[j] === '\\' && j + 1 < src.length) s += src[j++]; s += src[j++]; }
      if (j >= src.length) throw new QueryError('This /regex/ is never closed', pos);
      j++;
      let flags = '';
      while (j < src.length && /[a-z]/i.test(src[j])) flags += src[j++];
      try { out.push({ t: 're', v: new RegExp(s, flags.includes('i') || !/[A-Z]/.test(s) ? 'i' : ''), pos }); }
      catch { throw new QueryError(`Not a valid regular expression: /${s}/`, pos); }
      i = j; continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) { out.push({ t: 'op', v: op, pos }); i += op.length; continue; }
    if (ch === '-' && prev?.t !== 'op' && /[A-Za-z("']/.test(src[i + 1] ?? '')) {
      out.push({ t: 'word', v: 'not', pos }); i++; continue;
    }
    // a word: letters, digits and the punctuation spec ids, labels and wildcards use
    let j = i;
    while (j < src.length && /[^\s(),=:<>!~"']/.test(src[j])) j++;
    // a part label like 13(b)(ii): keep its brackets
    if (/^\*?\d+$/.test(src.slice(i, j))) while (src[j] === '(' && /^\([a-z]{1,4}\)/i.test(src.slice(j))) j = src.indexOf(')', j) + 1;
    if (j === i) throw new QueryError(`Unexpected '${ch}'`, pos);
    out.push({ t: 'word', v: src.slice(i, j), pos });
    i = j;
  }
  out.push({ t: 'end', pos: src.length });
  return out;
}

/* ---- syntax tree ---- */

type Value = { t: 'word' | 'str'; v: string } | { t: 're'; v: RegExp } | { t: 'range'; lo: number; hi: number };

export type Node =
  | { t: 'and' | 'or'; a: Node; b: Node }
  | { t: 'not'; a: Node }
  | { t: 'cmp'; field: Field; op: string; values: Value[]; pos: number }
  | { t: 'bool'; field: Field }
  | { t: 'text'; s: string };

export interface SortKey { field: string; desc: boolean }

export interface Query { where?: Node; order: SortKey[]; usesText: boolean }

const KEYWORDS = new Set(['and', 'or', 'not', 'in', 'between', 'order', 'by', 'asc', 'desc']);

export function parse(src: string): Query {
  const toks = lex(src);
  let k = 0;
  const peek = () => toks[k];
  const isWord = (w: string, t = peek()) => t.t === 'word' && t.v.toLowerCase() === w;
  let usesText = false;

  function expr(): Node {
    let a = term();
    while (isWord('or')) { k++; a = { t: 'or', a, b: term() }; }
    return a;
  }
  function term(): Node {
    let a = factor();
    for (;;) {
      const t = peek();
      if (isWord('and')) { k++; a = { t: 'and', a, b: factor() }; continue; }
      if (t.t === 'end' || (t.t === 'punct' && t.v === ')') || isWord('or') || isWord('order')) return a;
      a = { t: 'and', a, b: factor() };
    }
  }
  function factor(): Node {
    const t = peek();
    if (isWord('not')) { k++; return { t: 'not', a: factor() }; }
    if (t.t === 'punct' && t.v === '(') {
      k++;
      const e = expr();
      const c = peek();
      if (!(c.t === 'punct' && c.v === ')')) throw new QueryError("Expected ')' to close the bracket", c.pos);
      k++;
      return e;
    }
    if (t.t === 'str') { k++; usesText = true; return { t: 'text', s: t.v }; }
    if (t.t === 'word') {
      const next = toks[k + 1];
      const field = BY_NAME.get(t.v.toLowerCase());
      const isCond = next.t === 'op' || isWord('in', next) || isWord('between', next)
        || (isWord('not', next) && (isWord('in', toks[k + 2]) || isWord('between', toks[k + 2])));
      if (isCond) {
        if (!field) throw new QueryError(`Unknown field '${t.v}'. ${suggest(t.v)}`, t.pos);
        k++;
        return cond(field, t.pos);
      }
      if (field?.kind === 'bool') { k++; return { t: 'bool', field }; }
      if (KEYWORDS.has(t.v.toLowerCase())) throw new QueryError(`'${t.v}' needs something before it`, t.pos);
      k++;
      usesText = true;
      return { t: 'text', s: t.v };
    }
    if (t.t === 'end') throw new QueryError('The query ends too soon', t.pos);
    throw new QueryError(`Unexpected '${t.t === 'op' || t.t === 'punct' ? t.v : '…'}'`, t.pos);
  }
  function value(): Value {
    const t = peek();
    if (t.t === 'str') { k++; return { t: 'str', v: t.v }; }
    if (t.t === 're') { k++; return { t: 're', v: t.v }; }
    if (t.t === 'word') {
      k++;
      const m = /^(-?\d+(?:\.\d+)?)\.\.(-?\d+(?:\.\d+)?)$/.exec(t.v);
      if (m) return { t: 'range', lo: Number(m[1]), hi: Number(m[2]) };
      return { t: 'word', v: t.v };
    }
    throw new QueryError('Expected a value here', t.pos);
  }
  function cond(field: Field, pos: number): Node {
    if (field.name === 'text') usesText = true;
    let negate = false;
    if (isWord('not')) { k++; negate = true; }
    let node: Node;
    if (isWord('in')) {
      k++;
      const o = peek();
      if (!(o.t === 'punct' && o.v === '(')) throw new QueryError("Expected '(' after 'in'", o.pos);
      k++;
      const values = [value()];
      while (peek().t === 'punct' && (peek() as { v: string }).v === ',') { k++; values.push(value()); }
      const c = peek();
      if (!(c.t === 'punct' && c.v === ')')) throw new QueryError("Expected ',' or ')' in the list", c.pos);
      k++;
      node = { t: 'cmp', field, op: '=', values, pos };
    } else if (isWord('between')) {
      k++;
      const lo = value();
      if (!isWord('and')) throw new QueryError("Expected 'and' in 'between … and …'", peek().pos);
      k++;
      const hi = value();
      const n = (v: Value) => (v.t === 'word' || v.t === 'str') && !Number.isNaN(Number(v.v)) ? Number(v.v) : NaN;
      if (Number.isNaN(n(lo)) || Number.isNaN(n(hi))) throw new QueryError("'between' takes two numbers", pos);
      node = { t: 'cmp', field, op: '=', values: [{ t: 'range', lo: n(lo), hi: n(hi) }], pos };
    } else {
      if (negate) throw new QueryError("Expected 'in' or 'between' after 'not'", peek().pos);
      const o = peek();
      if (o.t !== 'op') throw new QueryError('Expected an operator such as = or >=', o.pos);
      k++;
      const op = o.v === ':' ? '=' : o.v === '<>' ? '!=' : o.v;
      node = { t: 'cmp', field, op, values: [value()], pos };
    }
    check(node as Extract<Node, { t: 'cmp' }>);
    return negate ? { t: 'not', a: node } : node;
  }

  const where = peek().t === 'end' || isWord('order') ? undefined : expr();
  const order: SortKey[] = [];
  if (isWord('order')) {
    k++;
    if (!isWord('by')) throw new QueryError("Expected 'by' after 'order'", peek().pos);
    k++;
    for (;;) {
      const t = peek();
      if (t.t !== 'word') throw new QueryError('Expected a field to sort by', t.pos);
      const f = BY_NAME.get(t.v.toLowerCase());
      if (!f?.sort) throw new QueryError(`Can't sort by '${t.v}'. Sort by: ${FIELDS.filter((x) => x.sort).map((x) => x.name).join(', ')}`, t.pos);
      k++;
      let desc = false;
      if (isWord('desc')) { k++; desc = true; } else if (isWord('asc')) k++;
      order.push({ field: f.name, desc });
      if (peek().t === 'punct' && (peek() as { v: string }).v === ',') { k++; continue; }
      break;
    }
  }
  const end = peek();
  if (end.t !== 'end') throw new QueryError(`Unexpected '${end.t === 'word' || end.t === 'op' || end.t === 'punct' ? end.v : '…'}' here`, end.pos);
  return { where, order, usesText };
}

function suggest(name: string): string {
  const n = name.toLowerCase();
  const near = [...BY_NAME.keys()].filter((f) => f.startsWith(n.slice(0, 2)) || n.startsWith(f.slice(0, 3)));
  return near.length ? `Did you mean ${near.slice(0, 3).join(' or ')}?` : 'See the list of fields.';
}

/** Catch the mistakes worth catching before running: a number field compared with a word, an unknown type. */
function check(n: Extract<Node, { t: 'cmp' }>) {
  const f = n.field;
  if (f.kind === 'bool') throw new QueryError(`'${f.name}' is yes-or-no: write it on its own, or 'not ${f.name}'`, n.pos);
  for (const v of n.values) {
    if (f.kind === 'num') {
      if (v.t === 're') throw new QueryError(`'${f.name}' is a number`, n.pos);
      if ((v.t === 'word' || v.t === 'str') && Number.isNaN(Number(v.v))) throw new QueryError(`'${f.name}' is a number, not '${v.v}'`, n.pos);
      if (n.op === '~' || n.op === '!~') throw new QueryError(`'~' is for words; compare '${f.name}' with = < > instead`, n.pos);
    } else if (['<', '>', '<=', '>='].includes(n.op) && f.kind !== 'month') {
      throw new QueryError(`'${n.op}' compares numbers; '${f.name}' isn't one`, n.pos);
    }
    if (f.values && (v.t === 'word' || v.t === 'str') && n.op !== '~' && n.op !== '!~' && !v.v.includes('*')
        && !f.values.some((x) => x.toLowerCase() === v.v.toLowerCase())) {
      throw new QueryError(`'${f.name}' is one of: ${f.values.join(', ')}`, n.pos);
    }
    if (f.kind === 'month' && (v.t === 'word' || v.t === 'str') && !MONTHS[v.v.toLowerCase()]) {
      throw new QueryError("'month' is jan, jun or oct", n.pos);
    }
  }
}

/* ---- running it ---- */

const globCache = new Map<string, RegExp>();
function glob(p: string): RegExp {
  let r = globCache.get(p);
  if (!r) {
    r = new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
    globCache.set(p, r);
  }
  return r;
}

const lower = (s: string) => s.toLowerCase();

/** One value of a field against one query value, for '=' (and for '~' when `contains`). */
function matchOne(f: Field, have: unknown, v: Value, contains: boolean, c: Ctx): boolean {
  if (f.kind === 'topic') {
    const t = c.bank.topics[have as number];
    if (!t) return false;
    if (v.t === 're') return v.v.test(t.id) || v.v.test(t.short) || v.v.test(t.text);
    if (v.t === 'range') { const x = Number(t.id); return x >= v.lo && x <= v.hi; }
    if (contains) { const s = lower(v.v); return lower(t.short).includes(s) || lower(t.text).includes(s) || lower(t.id) === s; }
    return v.v.includes('*') || v.v.includes('?') ? glob(v.v).test(t.id) : lower(t.id) === lower(v.v);
  }
  if (f.kind === 'num') {
    const x = have as number;
    if (v.t === 'range') return x >= v.lo && x <= v.hi;
    return v.t !== 're' && x === Number(v.v);
  }
  if (f.kind === 'month') {
    const x = have as string;
    if (v.t === 'range') return Number(x) >= v.lo && Number(x) <= v.hi;
    return v.t !== 're' && MONTHS[lower(v.v)] === x;
  }
  const s = String(have ?? '');
  if (v.t === 're') return v.v.test(s);
  if (v.t === 'range') { const x = Number(s); return x >= v.lo && x <= v.hi; }
  if (contains) return lower(s).includes(lower(v.v));
  if (f.name === 'variant' && /^(main|none|-)$/i.test(v.v)) return s === 'main';
  return v.v.includes('*') || v.v.includes('?') ? glob(v.v).test(s) : lower(s) === lower(v.v);
}

function cmpOrder(f: Field, have: unknown, v: Value, op: string): boolean {
  const x = f.kind === 'month' ? Number(have) : (have as number);
  const y = v.t === 'range' ? (op.startsWith('<') ? v.hi : v.lo) : v.t === 're' ? NaN
    : f.kind === 'month' ? Number(MONTHS[lower(v.v)]) : Number(v.v);
  switch (op) {
    case '<': return x < y;
    case '<=': return x <= y;
    case '>': return x > y;
    default: return x >= y;
  }
}

export type Pred = (r: Row) => boolean;

export function compile(n: Node | undefined, c: Ctx): Pred {
  if (!n) return () => true;
  switch (n.t) {
    case 'and': { const a = compile(n.a, c), b = compile(n.b, c); return (r) => a(r) && b(r); }
    case 'or': { const a = compile(n.a, c), b = compile(n.b, c); return (r) => a(r) || b(r); }
    case 'not': { const a = compile(n.a, c); return (r) => !a(r); }
    case 'bool': { const f = n.field; return (r) => !!f.get(r, c); }
    case 'text': {
      const s = lower(n.s);
      return (r) => lower(c.text?.[r.qi]?.[r.pi] ?? '').includes(s);
    }
    case 'cmp': {
      const { field: f, op, values } = n;
      const many = f.kind === 'set' || f.kind === 'topic';
      if (['<', '<=', '>', '>='].includes(op)) {
        return (r) => {
          const have = f.get(r, c);
          return many ? (have as unknown[]).some((h) => cmpOrder(f, h, values[0], op)) : cmpOrder(f, have, values[0], op);
        };
      }
      const contains = op === '~' || op === '!~';
      const neg = op === '!=' || op === '!~';
      return (r) => {
        const have = f.get(r, c);
        const hit = many
          ? (have as unknown[]).some((h) => values.some((v) => matchOne(f, h, v, contains, c)))
          : values.some((v) => matchOne(f, have, v, contains || f.kind === 'text', c));
        return neg ? !hit : hit;
      };
    }
  }
}

/* ---- results ---- */

/** A question and the parts of it that matched. */
export interface Hit { qi: number; parts: number[] }

export function run(bank: Bank, text: string[][] | undefined, q: Query): Hit[] {
  const c: Ctx = { bank, text };
  const pred = compile(q.where, c);
  const hits: Hit[] = [];
  bank.questions.forEach((question, qi) => {
    const paper = bank.papers[question.p];
    const parts: number[] = [];
    question.parts.forEach((part, pi) => { if (pred({ q: question, paper, part, qi, pi })) parts.push(pi); });
    if (parts.length) hits.push({ qi, parts });
  });
  return hits;
}

/** Sort hits in place. A part-level key ('marks', 'kind', 'topic') uses the first matched part of a question;
    in parts mode every hit has one part. Ties keep date (newest first), unit, question number. */
export function sortHits(bank: Bank, hits: Hit[], order: SortKey[], seed: string): Hit[] {
  const c: Ctx = { bank };
  const rand = new Map<string, number>();
  const rnd = (h: Hit) => {
    const key = `${h.qi}.${h.parts[0]}`;
    let x = rand.get(key);
    if (x === undefined) { x = hash(`${seed}|${key}`); rand.set(key, x); }
    return x;
  };
  const keys: SortKey[] = [...order, { field: 'date', desc: true }, { field: 'unit', desc: false }, { field: 'variant', desc: false },
    { field: 'q', desc: false }];
  const topicOrder = (r: Row) => (r.part.t.length ? Math.min(...r.part.t) : Infinity);
  const val = (h: Hit, f: string): number | string => {
    const question = bank.questions[h.qi];
    const r: Row = { q: question, paper: bank.papers[question.p], part: question.parts[h.parts[0]], qi: h.qi, pi: h.parts[0] };
    if (f === 'random') return rnd(h);
    if (f === 'topic') return topicOrder(r);
    if (f === 'kind') return KINDS.indexOf(r.part.k);
    if (f === 'marks') return h.parts.reduce((n, i) => n + question.parts[i].m, 0);
    if (f === 'month') return Number(r.paper.series.slice(5));
    if (f === 'date') return Number(r.paper.series.replace('-', ''));
    if (f === 'variant') return r.paper.variant ? 1 : 0;      // a series' main paper before its A paper
    return BY_NAME.get(f)!.get(r, c) as number | string;
  };
  return hits.sort((a, b) => {
    for (const k of keys) {
      const x = val(a, k.field), y = val(b, k.field);
      if (x === y) continue;
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      if (d) return k.desc ? -d : d;
    }
    return a.qi - b.qi || a.parts[0] - b.parts[0];
  });
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Split question hits into one hit per matched part. */
export function toParts(hits: Hit[]): Hit[] {
  return hits.flatMap((h) => h.parts.map((p) => ({ qi: h.qi, parts: [p] })));
}

/** Quote a value for a query if it needs it. */
export function quote(v: string): string {
  return /^[^\s(),=:<>!~"']+$/.test(v) && !KEYWORDS.has(v.toLowerCase()) ? v : `"${v.replace(/["\\]/g, '\\$&')}"`;
}
