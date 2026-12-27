/* A course lesson's own words (an article, a lab's instructions, a quiz's reasons), as Markdown with LaTeX between
   dollar signs, to HTML at build time, so no page ships a Markdown or KaTeX script for it. Lessons can come from
   students, so raw HTML is never let through: every "<" and "&" is escaped before Markdown reads the text. Links are
   left as plain text: outside pages go into a course as resources, which are checked, credited and link-checked, and
   a link inside the words would be none of those. Maths is cut out first, so Markdown can't mangle `_` and `*`
   inside it, and put back once the Markdown is done. */
import { marked } from 'marked';
import katex from 'katex';

const MATH = /\$\$([\s\S]+?)\$\$|\$(?=\S)([^$\n]+?)(?<=\S)\$(?!\d)/g;
const SLOT = /rcmath(\d+)xr/g;

/** One line (a quiz question or option): the same rules, without a wrapping paragraph. */
export function renderLessonLine(src: string): string {
  return renderLessonText(src, true);
}

export function renderLessonText(src: string, inline = false): string {
  const math: string[] = [];
  const cut = src.replace(MATH, (_, block?: string, inline?: string) => {
    math.push(katex.renderToString((block ?? inline ?? '').trim(), { displayMode: block !== undefined, throwOnError: false, strict: 'ignore', output: 'htmlAndMathml' }));
    return `rcmath${math.length - 1}xr`;
  });
  const safe = cut.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const renderer = new marked.Renderer();
  renderer.link = ({ text }) => text;
  renderer.image = ({ text }) => text;
  const html = (inline ? marked.parseInline(safe, { async: false, gfm: true, renderer }) : marked.parse(safe, { async: false, gfm: true, renderer })) as string;
  return html.replace(SLOT, (_, i: string) => math[Number(i)] ?? '');
}
