/* A lesson's blocks as Markdown, and back (issue #11). Every kind of block has its own Markdown (owner, 2026-12-28),
   so a writer who'd rather type than click can write a whole lesson as text, and the course file stays the same list
   of blocks either way. Going there and back loses nothing: fromMarkdown(toMarkdown(blocks)) gives the same blocks.

     ## Big heading            ### Small heading
     Text: ordinary Markdown, with maths between dollar signs. A line holding only +++ ends one text block and
       starts another, for two text blocks in a row.
     | a | b |                  a table: the first row is the heading row; a | inside a cell is written \|
     | --- | --- |
     ![[r11-5|Index laws]]      a video or notes the site has, by its id (the words after | are only a reminder)
     ![[https://…|Title|Who made it|video]]   a new link: its title, who made it, and its kind
     ![[lab:graph#derivative]]  a lab, and the tab to open it on
     ![[practice:P1.4.1 P1.4.2]] past-paper practice on these spec points
     ![[paper:WMA11_2025_10]]   a whole past paper of the unit, with the videos for each question
     ```quiz                    a quiz: "? " starts a question, "- [x]" is the right option, "> " the reason
     ? What is 2 + 2?
     - [ ] 3
     - [x] 4
     > Count them.
     ```

   A text line that would otherwise read as one of these (say it starts with ## or +++) is written with a \ in front,
   and the \ comes off when it's read back. Nothing here reads files, so it runs in the browser too. */
import type { Block, NewLink, QuizQuestion } from './courseRules';

const KINDS: NewLink['kind'][] = ['video', 'lecture', 'notes', 'examples', 'interactive', 'other'];
/** A text line that starts like a block (or like an escaped one, so the escape can be undone exactly). */
const STARTS_BLOCK = /^\\*(#|\+\+\+\s*$|\||!\[\[|```)/;
/** A quiz line that starts like a quiz part. */
const STARTS_PART = /^\\*(\?|- \[|>|```)/;
const esc = (s: string, re: RegExp) => s.split('\n').map((l) => (re.test(l) ? `\\${l}` : l)).join('\n');
const unesc = (l: string, re: RegExp) => (/^\\/.test(l) && re.test(l) ? l.slice(1) : l);
/** Inside a table cell or an embed, | and ] would end it early. */
const escField = (s: string) => s.replace(/\\(?=[|\]\\])/g, '\\\\').replace(/[|\]]/g, (c) => `\\${c}`);
const unescField = (s: string) => s.replace(/\\([|\]\\])/g, '$1');
/** Splits on | that aren't escaped. */
function splitOn(s: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && i + 1 < s.length) { cur += s[i] + s[i + 1]; i++; }
    else if (s[i] === '|') { out.push(cur); cur = ''; }
    else cur += s[i];
  }
  out.push(cur);
  return out;
}

export function toMarkdown(blocks: Block[], titleOf: (id: string) => string | undefined = () => undefined): string {
  const out: string[] = [];
  blocks.forEach((b, i) => {
    const prev = blocks[i - 1];
    switch (b.type) {
      case 'heading': out.push(`${b.level === 3 ? '###' : '##'} ${b.text.replace(/\n/g, ' ')}`); break;
      case 'text':
        if (prev?.type === 'text') out.push('+++');
        out.push(esc(b.text.replace(/^\n+|\n+$/g, ''), STARTS_BLOCK));
        break;
      case 'table': {
        const row = (r: string[]) => `| ${r.map((c) => escField(c.replace(/\n/g, ' '))).join(' | ')} |`;
        const [head, ...rest] = b.rows.length ? b.rows : [['']];
        out.push([row(head), `|${head.map(() => ' --- ').join('|')}|`, ...rest.map(row)].join('\n'));
        break;
      }
      case 'resource': {
        if (b.resource) { const t = titleOf(b.resource); out.push(`![[${b.resource}${t ? `|${escField(t)}` : ''}]]`); }
        else if (b.link) out.push(`![[${[b.link.url, b.link.title, b.link.creator, b.link.kind].map(escField).join('|')}]]`);
        else out.push('![[]]');
        break;
      }
      case 'lab': out.push(`![[lab:${b.slug}${b.tab ? `#${b.tab}` : ''}]]`); break;
      case 'practice': out.push(`![[practice:${b.points.join(' ')}]]`); break;
      case 'paper': out.push(`![[paper:${b.paper}]]`); break;
      case 'quiz': {
        const qs = b.questions.map((q) => [
          `? ${q.q.split('\n')[0]}${q.q.includes('\n') ? `\n${esc(q.q.slice(q.q.indexOf('\n') + 1), STARTS_PART)}` : ''}`,
          ...q.options.map((o, k) => `- [${k === q.answer ? 'x' : ' '}] ${o.replace(/\n/g, ' ')}`),
          ...(q.why?.trim() ? q.why.split('\n').map((l) => (l ? `> ${l}` : '>')) : []),
        ].join('\n'));
        out.push(['```quiz', qs.join('\n\n'), '```'].join('\n'));
        break;
      }
    }
  });
  return out.join('\n\n') + (out.length ? '\n' : '');
}

export interface ReadResult { blocks: Block[]; problems: string[] }

export function fromMarkdown(md: string): ReadResult {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  const problems: string[] = [];
  const say = (n: number, what: string) => problems.push(`Line ${n + 1}: ${what}`);
  let text: string[] | null = null;
  const endText = () => {
    if (text) {
      const t = text.join('\n').replace(/^\n+|\n+$/g, '');
      if (t) blocks.push({ type: 'text', text: t });
    }
    text = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m: RegExpMatchArray | null;
    if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) {
      endText();
      if (m[1].length !== 2 && m[1].length !== 3) say(i, 'a heading starts with ## (big) or ### (small)');
      blocks.push({ type: 'heading', level: m[1].length >= 3 ? 3 : 2, text: m[2].trim() });
    } else if (/^\+\+\+\s*$/.test(line)) {
      endText();
      text = [];
    } else if (line.startsWith('|')) {
      endText();
      const rows: string[][] = [];
      for (; i < lines.length && lines[i].startsWith('|'); i++) {
        const l = lines[i];
        if (rows.length === 1 && /^\|(\s*:?-{3,}:?\s*\|)+\s*$/.test(l)) continue;
        const cells = splitOn(l.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, ''));
        rows.push(cells.map((c) => unescField(c.trim())));
      }
      i--;
      if (rows.some((r) => r.length !== rows[0].length)) say(i, 'every row of a table needs the same number of cells');
      blocks.push({ type: 'table', rows });
    } else if ((m = /^!\[\[(.*)\]\]\s*$/.exec(line))) {
      endText();
      const body = m[1];
      if ((m = /^lab:([^#]*)(?:#(.*))?$/.exec(body))) blocks.push({ type: 'lab', slug: m[1].trim(), ...(m[2]?.trim() ? { tab: m[2].trim() } : {}) });
      else if ((m = /^practice:(.*)$/.exec(body))) blocks.push({ type: 'practice', points: m[1].split(/[\s,]+/).filter(Boolean) });
      else if ((m = /^paper:(.*)$/.exec(body))) blocks.push({ type: 'paper', paper: m[1].trim() });
      else {
        const f = splitOn(body).map((x) => unescField(x.trim()));
        if (/^https?:\/\//.test(f[0])) {
          const kind = (f[3] || 'video').toLowerCase() as NewLink['kind'];
          if (!KINDS.includes(kind)) say(i, `the kind of a link is one of: ${KINDS.join(', ')}`);
          blocks.push({ type: 'resource', link: { url: f[0], title: f[1] ?? '', creator: f[2] ?? '', kind: KINDS.includes(kind) ? kind : 'other' } });
        } else blocks.push({ type: 'resource', ...(f[0] ? { resource: f[0] } : {}) });
      }
    } else if (/^```quiz\s*$/.test(line)) {
      endText();
      const questions: QuizQuestion[] = [];
      const start = i;
      let q: QuizQuestion | null = null;
      let closed = false;
      let gap = 0;
      for (i++; i < lines.length; i++) {
        const l = lines[i];
        if (/^```\s*$/.test(l)) { closed = true; break; }
        if (/^(\?|- \[|>)/.test(l)) gap = 0;
        if ((m = /^\? ?(.*)$/.exec(l))) { q = { q: m[1], options: [], answer: -1 }; questions.push(q); }
        else if ((m = /^- \[([ xX])\] ?(.*)$/.exec(l))) {
          if (!q) { say(i, 'an option needs a question (a line starting with ?) above it'); continue; }
          if (m[1] !== ' ') { if (q.answer >= 0) say(i, 'only one option of a question can be marked [x]'); else q.answer = q.options.length; }
          q.options.push(m[2]);
        } else if ((m = /^> ?(.*)$/.exec(l))) {
          if (!q) { say(i, 'a reason needs a question above it'); continue; }
          q.why = q.why === undefined ? m[1] : `${q.why}\n${m[1]}`;
        } else if (!l.trim()) { if (q && !q.options.length && q.why === undefined) gap++; continue; }
        else if (q && !q.options.length && q.why === undefined) { q.q += `${'\n'.repeat(gap + 1)}${unesc(l, STARTS_PART)}`; gap = 0; continue; }
        else say(i, 'in a quiz, start a line with ? (a question), - [ ] or - [x] (an option) or > (the reason)');
      }
      if (!closed) say(start, 'a quiz needs a line with ``` to end it');
      blocks.push({ type: 'quiz', questions });
    } else {
      text ??= [];
      text.push(unesc(line, STARTS_BLOCK));
    }
  }
  endText();
  return { blocks, problems };
}

/** What each kind of block looks like as Markdown: the course builder's cheat sheet, and what "Add a block" types in
    while writing in Markdown. */
export const MARKDOWN_EXAMPLES: Record<Block['type'], string> = {
  heading: '## A big heading\n\n### A small heading',
  text: 'Your own words, with maths between dollar signs: $x^2 + 3x$.\n\nA new paragraph after a blank line.',
  table: '| $x$ | $x^2$ |\n| --- | --- |\n| 1 | 1 |\n| 2 | 4 |',
  resource: '![[paste a link here|Its title|Who made it|video]]',
  quiz: '```quiz\n? Your question\n- [ ] A wrong option\n- [x] The right option\n> Why it\'s right\n```',
  lab: '![[lab:the-lab-name]]',
  practice: '![[practice:P1.4.1 P1.4.2]]',
  paper: '![[paper:WMA11_2025_10]]',
};
