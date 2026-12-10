/* /llms.txt: a plain-text guide to the site for AI assistants (https://llmstxt.org). A student who uses their own
   Claude, ChatGPT or Gemini, with web browsing on, can point it here and it finds past papers, mark schemes and topic
   questions by itself, with no server of ours in between. Built from the same data as Kernel's map of the site. */
import type { APIRoute } from 'astro';
import { PAPER_SUBJECTS } from '../data/paperSubjects';
import { TOOLS } from '../data/tools';
import sources from '../../registry/sources.json';

export const GET: APIRoute = ({ site }) => {
  const root = (site?.href ?? 'https://ial-arsenal.thecodeheist.is-a.dev/').replace(/\/$/, '');
  const credit = Object.values(sources.providers as Record<string, { name: string; url: string; credit: string }>)
    .map((p) => `- ${p.name} (${p.url}): ${p.credit}`);
  const units = PAPER_SUBJECTS.map((s) => `- ${s.name}: ${s.units.map((u) => `${u.code} ${u.title}`).join('; ')}`);
  const labs = TOOLS.map((t) => `- [${t.title}](${root}${t.href}): ${t.blurb}`);
  const text = `# Edexcel IAL Arsenal

> Free study tools and a past-paper library for Edexcel International A Level Physics, Chemistry, Biology and Maths,
> made by students, for students. Non-commercial.

If a student sends you here, they are revising for Edexcel IAL exams. Use the official mark schemes linked below
when you mark or explain; don't invent marks or answers.

## Finding papers and questions (JSON, best for you)

- [Site map](${root}/kernel/index.json): every past paper (id, unit, series, link), every specification topic
  with the newest questions tagged with it, every unit, lab and community resource.
- One paper: ${root}/kernel/paper/<PAPER_ID>.json, for example ${root}/kernel/paper/WPH11_2019_01.json. Each
  checked question has \`context.qp\` (images of the question as printed) and \`context.ms\` (images of the official
  mark scheme), plus multiple-choice keys taken from the mark scheme.
- Paper ids are UNIT_YEAR_MONTH, for example WCH14_2023_06 (Chemistry unit 4, June 2023).

## Pages

- Papers for a subject: ${root}/papers/<subject>/ (subject is physics, chemistry, biology or maths)
- A topic and its questions: ${root}/papers/<subject>/topics/<topic id>/
- Mock exam builder: ${root}/papers/<subject>/mock/
- Question bank: ${root}/papers/<subject>/bank/

## Units

${units.join('\n')}

## Labs and drills

${labs.join('\n')}

## Where the papers come from

${credit.join('\n')}
`;
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
