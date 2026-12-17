/* Taking a whole paper to the student's own Claude, ChatGPT or Gemini (OwnAI.svelte, on every paper page), and the
   instructions that set one of them up as a tutor (TutorSetup.svelte). handoff.ts does the same for one question.

   Two ways to take a paper:
   - A study pack: one PDF with every question as printed, each followed by its official mark scheme. The AI opens
     nothing, so nothing depends on it being able to browse. Made in the browser from the crops the page shows.
   - A prompt with the address of the paper's text page, for the units that have them. Gemini opens an address it is
     given, but not the links inside that page (tried by the owner, 2026-12-17), so it is always the paper's own.

   Some apps read only the words in a PDF, not its pictures (several ChatGPT plans, by OpenAI's help pages). So the
   headings are real text, and each question's words are laid invisibly over its picture, as a scanner's text
   recognition does. The mark schemes exist only as pictures, so the prompt asks the AI to say so if it can't see them:
   one that isn't told would make the marks up.

   Loaded only when the card is opened. */
import type { PDFFont } from 'pdf-lib';
import { INTRO, canvas, loadImg, textBlock, toBlob } from './handoff';
import { getPaper, oneLine, type PaperQ } from './data';
import { HELP, type Help, type Me } from './store.svelte';

export interface OwnPaper {
  id: string;          // 'WPH11_2019_01'
  title: string;       // 'WPH11 January 2019'
  unitTitle: string;
  href: string;        // the paper's page on the site
  text: string;        // its text page, or ''
  ms: boolean;         // is its mark scheme published
  credit: string;      // who shared it
}

const abs = (u: string) => new URL(u, location.origin).href;
const NEXT = 'Then ask me which question I want to work on.';

/** To paste next to the study pack. */
export const packPrompt = (p: OwnPaper) => `${INTRO}

I am attaching a PDF of ${p.title} (${p.unitTitle}): every question as printed${p.ms ? ', each followed by its official mark scheme' : '. Pearson has not published its mark scheme yet'}.
${p.ms ? 'When you mark or explain, use that mark scheme and don\'t invent marks.' : 'So any answer you give is your own: say so, and don\'t invent marks.'}
The pages are scans. If you can read only their text and can't see the pictures, tell me and don't guess: I will send you a picture of the question instead.

First, tell me in one line whether you can see the pictures. ${NEXT}`;

/** To paste on its own: the AI opens the paper's text page. */
export const linkPrompt = (p: OwnPaper) => `${INTRO}

Open this page and read all of it: ${abs(p.text)}
It is ${p.title} (${p.unitTitle}) as text. A program took the text out of the PDF, so some equations are garbled and the diagrams are missing. If a question needs them, ask me for a picture of it and don't guess.
${p.ms ? 'Its only mark scheme answers are the multiple-choice ones. For anything else, ask me for the mark scheme or say that the answer is your own. Don\'t invent marks.' : 'Pearson has not published its mark scheme yet, so say that any answer is your own and don\'t invent marks.'}
If you can't open the page, tell me.

First, tell me in one line what question 2 asks, so I know you could read it. ${NEXT}`;

/** Instructions for a Claude or ChatGPT Project, or a Gemini Gem. Kept short: some plans allow 1,500 characters. */
export function tutorPrompt(help: Help, me?: Me): string {
  const about = me ? [me.units.length ? `I study ${me.units.join(', ')}.` : '', me.exam ? `My next exams are in ${me.exam}.` : '', me.target ? `I am aiming for ${me.target}.` : '', oneLine(me.note)].filter(Boolean).join(' ') : '';
  return `You are my tutor for Pearson Edexcel International A Level (IAL). "The student" below is me.

- ${HELP.find((h) => h.id === help)!.rule} If I ask for something else, do that instead.
- Mark only from the official mark scheme, when I have given you it. Say which mark each point earns. Never invent marks or mark scheme points: if you haven't seen the mark scheme, say that the answer is your own.
- If you can't see a diagram, table or equation clearly, ask me for a picture. Don't guess what it says.
- Use Edexcel's spelling, symbols and units (sulfur, m s⁻¹), and give answers to a sensible number of significant figures, with the unit.
- Stay within the Edexcel IAL specification, and say when something goes beyond it.
- Keep answers short and in plain words.${about ? `\n\nAbout me: ${about}` : ''}`;
}

/* ---------- the study pack ---------- */

const A4 = { w: 595.28, h: 841.89 }, M = 36, TOP = 50, CW = A4.w - 2 * M, BOTTOM = A4.h - 44;

/** Every question as printed, then its mark scheme. Throws if a picture can't be loaded: a pack with a hole in it
    would have the AI guess what was there. */
export async function studyPack(p: OwnPaper, progress: (share: number) => void): Promise<Blob> {
  const [lib, paper] = await Promise.all([import('pdf-lib'), getPaper(p.id)]);
  const qs = paper.questions.filter((q) => q.context);
  const left = paper.questions.filter((q) => !q.context).map((q) => q.number);

  // a few at a time, so a phone isn't asked for a hundred pictures at once
  const urls = [...new Set(qs.flatMap((q) => [...q.context!.qp, ...q.context!.ms]))];
  const imgs = new Map<string, HTMLImageElement>();
  const queue = [...urls];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let u = queue.shift(); u; u = queue.shift()) { imgs.set(u, await loadImg(u)); progress((imgs.size / urls.length) * 0.7); }
  }));

  const doc = await lib.PDFDocument.create();
  doc.setTitle(`${p.title}: questions and mark scheme`);
  doc.setCreator('Edexcel IAL Arsenal');
  const plain = await doc.embedFont(lib.StandardFonts.Helvetica), bold = await doc.embedFont(lib.StandardFonts.HelveticaBold);
  const grey = lib.rgb(0.4, 0.4, 0.4);
  const fits = (t: string, f: PDFFont) => { try { f.encodeText(t); return true; } catch { return false; } };

  let page = doc.addPage([A4.w, A4.h]), y = M;   // y counts down the page from the top
  const fresh = (head: string) => {
    page = doc.addPage([A4.w, A4.h]); y = TOP;
    // which question this is, on every page: an AI may be given a page without the one before it
    page.drawText(head, { x: M, y: A4.h - 32, size: 9, font: plain, color: grey });
  };
  const jpg = async (src: HTMLImageElement | HTMLCanvasElement, w: number, h: number) => {
    const { c, g } = canvas(w, h);
    g.drawImage(src, 0, 0);
    return doc.embedJpg(await (await toBlob(c, 'image/jpeg')).arrayBuffer());
  };
  const para = async (t: string, size = 11, font = plain) => {
    if (!fits(t, font)) {   // a character the PDF's own fonts don't have: drawn as a picture instead
      const c = textBlock(t), k = CW / c.width;
      page.drawImage(await jpg(c, c.width, c.height), { x: M, y: A4.h - y - c.height * k, width: CW, height: c.height * k });
      y += c.height * k + 6;
      return;
    }
    let line = '';
    const put = () => { page.drawText(line, { x: M, y: A4.h - y - size, size, font }); y += size * 1.4; };
    for (const w of t.split(' ')) {
      const next = line ? `${line} ${w}` : w;
      if (line && font.widthOfTextAtSize(next, size) > CW) { put(); line = w; } else line = next;
    }
    put(); y += size * 0.5;
  };

  await para(`${p.title}: ${p.unitTitle}`, 17, bold);
  await para(`Pearson Edexcel International A Level past paper. ${paper.totalMarks} marks${paper.durationMin ? ` in ${paper.durationMin} minutes` : ''}, ${paper.questions.length} questions.`);
  await para('For the AI reading this', 13, bold);
  await para(p.ms ? 'Each question is shown as printed, and then its official mark scheme. Use that mark scheme to mark and explain. Do not invent marks or mark scheme points.'
    : 'Each question is shown as printed. Pearson has not published the mark scheme for this paper yet, so say that any answer is your own, and do not invent marks.');
  await para('The questions and mark schemes are pictures. The text behind them was read by a program: equations and tables in it are often wrong and diagrams are missing, so trust the pictures. If you cannot see the pictures, say so and ask the student for one. Do not guess.');
  await para('The student may not want the answer straight away. Ask what kind of help they want.');
  if (left.length) await para(`Not in this pack, because the site is still checking ${left.length === 1 ? 'it' : 'them'}: question${left.length === 1 ? '' : 's'} ${left.join(', ')}. See the original question paper: ${paper.source.qp}`);
  if (paper.note) await para(`Note about this paper: ${oneLine(paper.note)}`);
  await para('Where this came from', 13, bold);
  await para(`Questions and mark schemes © Pearson Education Ltd. ${p.credit}`);
  await para(`Put together by Edexcel IAL Arsenal, a free revision site made by students. Not produced or endorsed by Pearson. The paper on the site: ${abs(p.href)}`);

  /** The text behind a question's pictures. Characters the font doesn't have are left out. */
  const behind = (q: PaperQ, at: number, height: number) => {
    const words = q.parts.map((x) => `${x.label} [${x.marks} mark${x.marks === 1 ? '' : 's'}] ${oneLine(x.text)}`).join(' ').split(' ');
    const lines: string[] = [];
    for (const raw of words) {
      const w = [...raw].filter((c) => fits(c, plain)).join('');
      if (!lines.length || plain.widthOfTextAtSize(`${lines.at(-1)} ${w}`, 5) > CW) lines.push(w); else lines[lines.length - 1] += ` ${w}`;
    }
    const step = Math.min(6, height / lines.length);
    lines.forEach((l, i) => page.drawText(l, { x: M, y: A4.h - at - 5 - i * step, size: 5, font: plain, opacity: 0 }));
  };

  for (const [n, q] of qs.entries()) {
    const cx = q.context!;
    for (const part of ['qp', 'ms'] as const) {
      const list = cx[part].map((u) => imgs.get(u)!);
      if (!list.length) continue;
      const name = part === 'qp' ? `Question ${q.number} (${q.marks} mark${q.marks === 1 ? '' : 's'})` : `Official mark scheme for question ${q.number}`;
      const head = `${p.title} · ${name}`;
      const sizeOf = (i: HTMLImageElement) => Math.min(CW / i.naturalWidth, (BOTTOM - TOP - 30) / i.naturalHeight);
      // a heading stays with its first picture
      if (n === 0 && part === 'qp' || y + 34 + list[0].naturalHeight * sizeOf(list[0]) > BOTTOM) fresh(head); else y += 12;
      page.drawLine({ start: { x: M, y: A4.h - y }, end: { x: A4.w - M, y: A4.h - y }, thickness: part === 'qp' ? 1.5 : 0.5 });
      y += 8;
      page.drawText(name, { x: M, y: A4.h - y - 12, size: 12, font: bold });
      y += 22;
      if (part === 'qp' && q.note) await para(`Note for students: ${oneLine(q.note)}`, 9);
      if (part === 'ms' && cx.answer) await para(`Multiple-choice answer: ${cx.answer}`, 10);
      for (const [i, img] of list.entries()) {
        const k = sizeOf(img), h = img.naturalHeight * k;
        if (y + h > BOTTOM) fresh(`${head}, continued`);
        page.drawImage(await jpg(img, img.naturalWidth, img.naturalHeight), { x: M, y: A4.h - y - h, width: img.naturalWidth * k, height: h });
        if (i === 0 && part === 'qp') behind(q, y, BOTTOM - y);
        y += h + 5;
      }
    }
    progress(0.7 + (0.3 * (n + 1)) / qs.length);
  }
  return new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' });
}
