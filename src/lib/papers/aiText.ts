/* Plain-text pages of the past papers for a student's own AI (Claude, ChatGPT, Gemini). Those apps read a page's
   text, and some open only links they have already seen, so the pages lead to each other by full address: /llms.txt
   -> subject -> unit -> paper. Nothing asks the AI to work out an address. Each page is small, because an AI has to
   read all of it.

   This is a trial on one unit (TEXT_UNITS, in textUnits.ts). Gemini reads a paper's page when it's given that page's
   address, but doesn't follow the links to it (tried 2026-12-17), so the site always hands over the paper's own address
   (ownAi.ts, handoff.ts).

   The question text is pulled out of the PDF by a program and the mark schemes are pictures, so every paper page
   says what is missing and where the real thing is. An AI that isn't told would fill the gaps with guesses. */
import { PAPER_SUBJECTS } from '../../data/paperSubjects';
import { NO_MS_YET, hasMarkScheme, isPublished, notesFor, paperSlug, papersForUnit, questionNote, safeUrl, seriesName, topicIndex } from './registry';
import { TEXT_UNITS } from './textUnits';
import type { Paper, Question } from './types';

export { TEXT_UNITS };

/** The subjects and units that have text pages. */
export const textSubjects = PAPER_SUBJECTS
  .map((s) => ({ ...s, units: s.units.filter((u) => TEXT_UNITS.includes(u.code)) }))
  .filter((s) => s.units.length);
type TextSubject = (typeof textSubjects)[number];
type TextUnit = TextSubject['units'][number];

export const subjectTextPath = (s: { id: string }) => `/ai/${s.id}.txt`;
export const unitTextPath = (s: { id: string }, unit: string) => `/ai/${s.id}/${unit.toLowerCase()}.txt`;
export const paperTextPath = (p: Paper) => `/ai/${p.subject}/${p.unit.toLowerCase()}/${paperSlug(p)}.txt`;

/** The site's address without a slash at the end, to put in front of a path. */
export const siteRoot = (site?: URL) => (site?.href ?? 'https://ial-arsenal.thecodeheist.is-a.dev/').replace(/\/$/, '');
export const asText = (text: string) => new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

const oneLine = (s = '') => s.replace(/\s+/g, ' ').trim();
const marks = (n: number) => `${n} mark${n === 1 ? '' : 's'}`;
const KINDS: Record<string, string> = { mcq: 'multiple choice', calc: 'calculation', short: 'short answer', draw: 'drawing or graph', extended: 'extended writing' };

export function subjectText(s: TextSubject, root: string): string {
  return `# Edexcel IAL ${s.name} past papers, as text

Open the unit you need. Each unit page lists its papers.

${s.units.map((u) => `- ${u.code} ${u.title}: ${root}${unitTextPath(s, u.code)}`).join('\n')}

This is a trial, so only the units above have text pages. Every ${s.name} paper, with pictures: ${root}/papers/${s.id}/
Guide to the whole site: ${root}/llms.txt
`;
}

export function unitText(s: TextSubject, u: TextUnit, root: string): string {
  const papers = [...papersForUnit(s.id, u.code)].reverse();
  return `# ${u.code} ${u.title}: Edexcel IAL ${s.name} past papers, as text

${papers.length} papers, newest first. Open the one you need: it has each question's text, marks and specification
topics, the multiple-choice answers, and links to the question paper and mark scheme PDFs.

${papers.map((p) => `- ${seriesName(p)}${hasMarkScheme(p) ? '' : ' (no mark scheme published yet)'}: ${root}${paperTextPath(p)}`).join('\n')}

All ${s.name} units with text pages: ${root}${subjectTextPath(s)}
`;
}

function questionLines(p: Paper, q: Question, page: string): string {
  const head = `## Question ${q.number} (${marks(q.marks)})`;
  if (!isPublished(q)) return `${head}\n\nNot checked yet, so it is left out here. It is in the question paper PDF.`;
  const topics = topicIndex(p.subject);
  const note = questionNote(p, q);
  const parts = q.parts.map((x) => {
    const about = x.topics.map((t) => `${t} ${topics.get(t)?.short ?? ''}`.trim()).join('; ');
    const answer = x.answer ? `\nAnswer, from the mark scheme: ${x.answer}`
      : x.kind === 'mcq' ? `\nAnswer: not known here. ${hasMarkScheme(p) ? 'See the mark scheme PDF.' : NO_MS_YET}` : '';
    return `${x.label} [${marks(x.marks)}, ${KINDS[x.kind] ?? x.kind}]\nText: ${oneLine(x.text) || '(none could be read)'}${answer}${about ? `\nSpecification: ${about}` : ''}`;
  });
  return `${head}\n\nAs printed, with pictures: ${page}#q${q.number}${note ? `\nNote for students: ${note}` : ''}\n\n${parts.join('\n\n')}`;
}

const MS_ADVICE = `- The only mark scheme answers here are the multiple-choice ones. For every other question, open the mark scheme PDF
  or ask the student for a picture of it. Don't make up marks or mark scheme points: if you haven't seen the mark
  scheme, say that your answer is your own.`;
const NO_MS_ADVICE = `- There is no mark scheme for this paper yet, so there are no official answers. Say that any answer you give is your
  own, and don't make up marks or mark scheme points.`;

export function paperText(s: TextSubject, u: TextUnit, p: Paper, root: string): string {
  const page = `${root}/papers/${s.id}/${paperSlug(p)}/`;
  const note = notesFor(p).paper;
  const { qp, ms } = p.source;
  const credits = [...new Map([qp, ...(ms ? [ms] : [])].map((x) => [x.via.name, x.via])).values()];
  return `# ${u.code} ${u.title}, ${seriesName(p)}: Edexcel IAL ${s.name} past paper, as text

Total: ${marks(p.totalMarks)}${p.durationMin ? ` in ${p.durationMin} minutes` : ''}.
Question paper PDF: ${safeUrl(qp.url)}
Mark scheme PDF: ${ms ? safeUrl(ms.url) : NO_MS_YET}
The paper on the site, with pictures: ${page}
${credits.map((v) => `Source: ${v.name} (${v.url}). ${v.credit}`).join('\n')}
${note ? `Note for students: ${note}\n` : ''}
## Read this first

- A program pulled this text out of the PDF. The symbols are right, but everything is on one line: powers look like
  ordinary numbers (10−6 or 10–6 means 10 to the power −6, m s−2 means metres per second squared), and the pieces of
  fractions and tables can be out of order. Diagrams are missing, and so is anything printed before the first part of
  a question. If a question doesn't make sense without them, say so and ask
  the student for a picture of it. Don't guess what it says.
${ms ? MS_ADVICE : NO_MS_ADVICE}
- The specification points were tagged by this site, not by Pearson.

${p.questions.map((q) => questionLines(p, q, page)).join('\n\n')}

## More papers

All ${u.code} papers as text: ${root}${unitTextPath(s, u.code)}
`;
}
