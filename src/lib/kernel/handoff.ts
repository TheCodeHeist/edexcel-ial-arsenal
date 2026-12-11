/* Asking Claude, ChatGPT or Gemini instead of Kernel. Many students already pay for one of these apps, or Kernel's
   free allowance has run out for the day. A subscription works only inside its own app, so the site can't call
   it. Instead the site copies the question for the student to paste into whichever app they use. It never opens
   the app itself: students who keep their chats organised don't want a new tab on every click.

   For a past-paper question the copy is one picture: what to ask, drawn as text at the top, then the question as
   printed, then the official mark scheme. These apps can't see a picture behind a link (they read a page's text),
   and a paste carries one thing only: we tried text and a picture on the clipboard together, and HTML with the
   picture inside, and each app kept just one of them. One picture with everything in it needs one paste. Labs
   have no pictures, so they copy text. A small card under the button says what was copied and offers the text
   instead, or the picture as a file for phones and browsers that can't copy pictures.

   Two places use this: "Copy for another AI" under a Kernel answer that failed, and the button next to every "Ask
   Kernel" button. */
import type { KChat, KContext } from './store.svelte';

/* The marks, shown in the card only to name the apps the copy is for: Claude and Gemini from Simple Icons (CC0);
   OpenAI's from Bootstrap Icons (MIT), on its 16-unit box. They are the companies' trademarks. */
const CLAUDE = 'm4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z';
const OPENAI = 'M14.949 6.547a3.94 3.94 0 0 0-.348-3.273 4.11 4.11 0 0 0-4.4-1.934A4.1 4.1 0 0 0 8.423.2 4.15 4.15 0 0 0 6.305.086a4.1 4.1 0 0 0-1.891.948 4.04 4.04 0 0 0-1.158 1.753 4.1 4.1 0 0 0-1.563.679A4 4 0 0 0 .554 4.72a3.99 3.99 0 0 0 .502 4.731 3.94 3.94 0 0 0 .346 3.274 4.11 4.11 0 0 0 4.402 1.933c.382.425.852.764 1.377.995.526.231 1.095.35 1.67.346 1.78.002 3.358-1.132 3.901-2.804a4.1 4.1 0 0 0 1.563-.68 4 4 0 0 0 1.14-1.253 3.99 3.99 0 0 0-.506-4.716m-6.097 8.406a3.05 3.05 0 0 1-1.945-.694l.096-.054 3.23-1.838a.53.53 0 0 0 .265-.455v-4.49l1.366.778q.02.011.025.035v3.722c-.003 1.653-1.361 2.992-3.037 2.996m-6.53-2.75a2.95 2.95 0 0 1-.36-2.01l.095.057L5.29 12.09a.53.53 0 0 0 .527 0l3.949-2.246v1.555a.05.05 0 0 1-.022.041L6.473 13.3c-1.454.826-3.311.335-4.15-1.098m-.85-6.94A3.02 3.02 0 0 1 3.07 3.949v3.785a.51.51 0 0 0 .262.451l3.93 2.237-1.366.779a.05.05 0 0 1-.048 0L2.585 9.342a2.98 2.98 0 0 1-1.113-4.094zm11.216 2.571L8.747 5.576l1.362-.776a.05.05 0 0 1 .048 0l3.265 1.86a3 3 0 0 1 1.173 1.207 2.96 2.96 0 0 1-.27 3.2 3.05 3.05 0 0 1-1.36.997V8.279a.52.52 0 0 0-.276-.445m1.36-2.015-.097-.057-3.226-1.855a.53.53 0 0 0-.53 0L6.249 6.153V4.598a.04.04 0 0 1 .019-.04L9.533 2.7a3.07 3.07 0 0 1 3.257.139c.474.325.843.778 1.066 1.303.223.526.289 1.103.191 1.664zM5.503 8.575 4.139 7.8a.05.05 0 0 1-.026-.037V4.049c0-.57.166-1.127.476-1.607s.752-.864 1.275-1.105a3.08 3.08 0 0 1 3.234.41l-.096.054-3.23 1.838a.53.53 0 0 0-.265.455zm.742-1.577 1.758-1 1.762 1v2l-1.755 1-1.762-1z';
const GEMINI = 'M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81';
const APPS = [
  { name: 'Claude', icon: CLAUDE, box: '0 0 24 24' },
  { name: 'ChatGPT', icon: OPENAI, box: '0 0 16 16' },
  { name: 'Gemini', icon: GEMINI, box: '0 0 24 24' },
];

const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n) + ' …' : t);
const abs = (u: string) => new URL(u, location.origin).href;
const INTRO = 'I am revising for Edexcel International A Level exams, using the free site Edexcel IAL Arsenal.';

/** What a different AI needs to know about a past-paper question. inPicture: the text is drawn above the question's
    and mark scheme's crops, in one picture; otherwise it goes alone, as text. */
function contextLines(cx: KContext, inPicture: boolean): string[] {
  const out = [`\nThe question: ${cx.title}${cx.subtitle ? ` (${cx.subtitle})` : ''}, ${cx.marks} mark${cx.marks === 1 ? '' : 's'}. ${abs(cx.href)}`];
  const ms = cx.ms.length > 0;
  if (inPicture) out.push(ms ? 'Below this text: the question as printed, then the official mark scheme. Use the mark scheme to mark and explain, and don\'t invent marks.' : 'Below this text: the question as printed.');
  else if (cx.qp.length) out.push(`I can send you a picture of the question${ms ? ' and its official mark scheme' : ''} if you need it.`);
  if (!ms && cx.noMs) out.push('Pearson has not published the mark scheme for this paper yet.');
  if (cx.answer) out.push(`Multiple-choice key from the mark scheme: ${cx.answer}`);
  return out;
}

const llms = () => `\nIf you can browse the web, ${abs('/llms.txt')} explains how to find past papers, mark schemes and topic questions on the site.`;

/** A fresh question for another AI: about a past-paper question, or about what a lab on the page shows. */
export function askPrompt(o: { ask: string; context?: KContext; page?: { name: string; state?: string }; inPicture?: boolean }): string {
  const out = [INTRO];
  if (o.context) out.push(...contextLines(o.context, !!o.inPicture));
  if (o.page) {
    out.push(`\nI am on the site's ${o.page.name}: ${location.href.split('#')[0]}`);
    if (o.page.state) out.push(`It shows this right now:\n${o.page.state}`);
  }
  out.push(`\n${o.ask}`, llms());
  return out.join('\n');
}

/** What to ask about a past-paper question when the student hasn't typed anything yet. */
export const QUESTION_ASK = 'Please help me with this question. Show me how to start and take it step by step, as the mark scheme would award marks. Check with me before giving the full answer.';

/** The chat as one message a different AI can pick up from. */
export function handoffPrompt(chat: KChat, inPicture = false): string {
  const msgs = chat.messages.filter((m) => m.text.trim() || m.photo);
  const lastUser = msgs.findLastIndex((m) => m.role === 'user');
  const ask = lastUser >= 0 ? msgs[lastUser] : null;
  const before = msgs.slice(Math.max(0, lastUser - 6), Math.max(0, lastUser)).filter((m) => m.text.trim());
  const out: string[] = [`${INTRO} Please carry on helping me here.`];
  if (chat.context) out.push(...contextLines(chat.context, inPicture));
  if (before.length) {
    out.push('\nOur chat so far, with the site\'s AI helper:');
    for (const m of before) out.push(`${m.role === 'user' ? 'Me' : 'Helper'}: ${clip(m.text.trim(), 1200)}`);
  }
  if (ask) {
    out.push(`\nMy question now: ${ask.text.trim()}`);
    if (ask.photo) out.push('(I had attached a photo there. I will send it again here.)');
  }
  out.push(llms());
  return out.join('\n');
}

/* ---------- the picture ---------- */

const W = 1100, PAD = 28;
const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src;
});

/** Breaks text into lines that fit the width; a link longer than a line is split wherever it has to be. */
function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (let word of para.split(' ')) {
      while (g.measureText(word).width > width) {
        let k = word.length;
        while (k > 1 && g.measureText(word.slice(0, k)).width > width) k--;
        if (line) { lines.push(line); line = ''; }
        lines.push(word.slice(0, k));
        word = word.slice(k);
      }
      const next = line ? `${line} ${word}` : word;
      if (line && g.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** One PNG (the clipboard takes no other picture type): the text, then the question's crops, then the mark
    scheme's, each under a heading. Black on white like the paper itself, whatever the site's palette. */
export async function questionPicture(text: string, cx: KContext): Promise<Blob> {
  const [qp, ms] = await Promise.all([cx.qp, cx.ms].map((l) => Promise.all(l.map(loadImg))));
  const sections = [{ title: 'The question', imgs: qp }, { title: 'The official mark scheme', imgs: ms }].filter((s) => s.imgs.length);
  const inner = W - 2 * PAD, LH = 28, FONT = '20px system-ui, sans-serif', HEAD = 'bold 22px system-ui, sans-serif';
  const h = (i: HTMLImageElement) => Math.round(i.naturalHeight * (inner / i.naturalWidth));
  const c = document.createElement('canvas');
  let g = c.getContext('2d');
  if (!g) throw new Error('no canvas');
  g.font = FONT;
  const lines = wrap(g, text.trim(), inner);
  c.width = W;
  c.height = PAD + lines.length * LH + sections.reduce((a, s) => a + PAD + 48 + s.imgs.reduce((b, i) => b + h(i) + 12, 0), 0) + PAD;
  g = c.getContext('2d')!; // resizing resets the drawing state
  g.fillStyle = 'white'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = 'black'; g.textBaseline = 'top'; g.font = FONT;
  let y = PAD;
  for (const l of lines) { g.fillText(l, PAD, y); y += LH; }
  for (const s of sections) {
    y += PAD;
    g.fillRect(PAD, y, inner, 2);
    g.font = HEAD; g.fillText(s.title, PAD, y + 14); y += 48;
    for (const i of s.imgs) { g.drawImage(i, PAD, y, inner, h(i)); y += h(i) + 12; }
  }
  return new Promise<Blob>((r, rej) => c.toBlob((b) => (b ? r(b) : rej(new Error('no picture'))), 'image/png'));
}

/* ---------- copying ---------- */

/** Text may still be being worked out (a lab reading its graph): a ClipboardItem can wait for it while the click
    still counts as the student's, which writeText after an await can't. */
async function copyText(text: string | Promise<string>): Promise<boolean> {
  try {
    if (typeof text === 'string') await navigator.clipboard.writeText(text);
    else await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then((t) => new Blob([t], { type: 'text/plain' })) })]);
    return true;
  } catch {
    try { await navigator.clipboard.writeText(await text); return true; } catch { return false; }
  }
}
async function copyPicture(png: Promise<Blob>): Promise<boolean> {
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]); return true; } catch { return false; }
}
function canCopyPictures(): boolean {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
  const supports = (ClipboardItem as unknown as { supports?: (type: string) => boolean }).supports;
  return supports ? supports('image/png') : true;
}

/* ---------- the card ---------- */

/** What one button copies. prompt(true) is the text drawn into the picture; prompt(false) is sent as text alone. */
export interface CopyJob {
  prompt: (inPicture: boolean) => string | Promise<string>;
  context?: KContext;
}

const LOGOS = APPS.map((a) => `<svg viewBox="${a.box}" aria-hidden="true"><path d="${a.icon}"/></svg>`).join('');
let openGroup: HTMLElement | null = null;

/** Copies for the button group (a .kx-else holding a .kx-else-card) and opens its card: what was copied, and the
    other ways to take it. Call it straight from the click, before any await, or the browser refuses the copy. */
export function showCopyCard(group: HTMLElement, job: CopyJob) {
  const card = group.querySelector<HTMLElement>('.kx-else-card');
  if (!card) return;
  listen();
  if (openGroup && openGroup !== group) hideCopyCard(openGroup);
  openGroup = group;
  const cx = job.context?.qp.length ? job.context : undefined;
  let picture: Promise<Blob> | null = null;
  const getPicture = () => (picture ??= Promise.resolve(job.prompt(true)).then((t) => questionPicture(t, cx!)));
  const asPicture = !!cx && canCopyPictures();
  const first = asPicture ? copyPicture(getPicture()) : copyText(job.prompt(false));

  card.innerHTML = `<div class="kx-cc-head"><span class="kx-cc-logos">${LOGOS}</span><b>Ask Claude, ChatGPT or Gemini</b>`
    + '<button type="button" class="kx-cc-x" data-cc="close" aria-label="Close">×</button></div>'
    + `<p class="kx-cc-msg" role="status">${cx ? 'Making the picture…' : 'Copying…'}</p><div class="kx-cc-row"></div>`
    + '<textarea class="kx-cc-text" readonly rows="5" hidden aria-label="The question, to copy by hand"></textarea>';
  const msg = card.querySelector<HTMLElement>('.kx-cc-msg')!;
  const row = card.querySelector<HTMLElement>('.kx-cc-row')!;
  const area = card.querySelector<HTMLTextAreaElement>('.kx-cc-text')!;
  const say = (t: string) => { msg.textContent = t; placeBelow(group); };
  const offer = (list: [string, string][]) => {
    row.innerHTML = list.map(([k, label]) => `<button type="button" class="btn sm" data-cc="${k}">${label}</button>`).join('');
    placeBelow(group);
  };
  const byHand = async () => {
    area.value = await job.prompt(false);
    area.hidden = false;
    say('Your browser didn’t let the site copy. Select the text below and copy it.');
  };
  const PASTE = 'Paste it into your chat and send.';
  const NO_PIC = cx ? ' The AI can’t see the question this way, so save the picture and attach it too.' : '';

  card.onclick = async (e) => {
    const k = (e.target as Element).closest<HTMLElement>('[data-cc]')?.dataset.cc;
    if (k === 'close') hideCopyCard(group, true);
    else if (k === 'text') { if (await copyText(job.prompt(false))) say(`Copied as text. ${PASTE}${NO_PIC}`); else await byHand(); }
    else if (k === 'picture') say((await copyPicture(getPicture())) ? `Copied the picture again. ${PASTE}` : 'Your browser didn’t let the site copy the picture. Save it instead.');
    else if (k === 'save') {
      try {
        const u = URL.createObjectURL(await getPicture());
        Object.assign(document.createElement('a'), { href: u, download: `${cx!.title.replace(/[^\w.-]+/g, '_')}.png` }).click();
        setTimeout(() => URL.revokeObjectURL(u), 30000);
        say('Saved. Attach it in the app with its + or paperclip button.');
      } catch { say('Couldn’t load the question’s pictures. Check your connection and try again.'); }
    }
  };

  void first.then(async (ok) => {
    if (asPicture && ok) {
      say(`Copied as one picture: what to ask, then the question, then its official mark scheme. ${PASTE}`);
      offer([['picture', 'Copy again'], ['text', 'Copy as text'], ['save', 'Save picture']]);
    } else if (asPicture) {
      // no picture: the crops didn't load, or this browser won't copy one. The text still helps.
      const loaded = await getPicture().then(() => true, () => false);
      const copied = await copyText(job.prompt(false));
      if (copied) say(`${loaded ? 'Your browser didn’t let the site copy the picture' : 'Couldn’t load the question’s pictures'}, so it is copied as text. ${PASTE}${loaded ? NO_PIC : ''}`);
      else await byHand();
      offer(loaded ? [['save', 'Save picture'], ['text', 'Copy text']] : [['text', 'Copy text']]);
    } else if (ok) {
      say(cx ? `Copied as text: this browser can’t copy pictures. ${PASTE}${NO_PIC}` : `Copied. ${PASTE}`);
      offer(cx ? [['save', 'Save picture'], ['text', 'Copy again']] : [['text', 'Copy again']]);
    } else {
      await byHand();
      if (cx) offer([['save', 'Save picture']]);
    }
  });
  card.classList.add('on');
  placeBelow(group);
}

export function hideCopyCard(group: HTMLElement, focusButton = false) {
  const card = group.querySelector<HTMLElement>('.kx-else-card');
  if (card) { card.classList.remove('on'); card.innerHTML = ''; card.onclick = null; }
  if (openGroup === group) openGroup = null;
  placeBelow(group);
  if (focusButton) group.querySelector<HTMLElement>('.kx-else-go')?.focus();
}

/** The card is a popover: the browser draws it above the whole page, so a toolbar that scrolls sideways (Graph
    Lab's, on a phone), a card or Kernel's panel can't cut it off. This pins it under its button, right edges lined
    up, kept on the screen. Call it after any change. */
export function placeBelow(group: HTMLElement) {
  const card = group.querySelector<HTMLElement>('.kx-else-card');
  if (!card) return;
  const on = card.classList.contains('on');
  if (typeof card.showPopover === 'function') { // older browsers: CSS alone shows it, in place
    const shown = card.matches(':popover-open');
    if (on && !shown) card.showPopover();
    else if (!on && shown) card.hidePopover();
  }
  if (!on) return;
  const r = group.getBoundingClientRect();
  const w = document.documentElement.clientWidth;
  // measured from the left, which every browser agrees on
  card.style.left = `${Math.round(Math.max(8, Math.min(r.right - card.offsetWidth, w - card.offsetWidth - 8)))}px`;
  card.style.top = `${Math.round(r.bottom + 6)}px`;
}

/* One set of page listeners for every card: a click elsewhere or Escape closes it, and it follows its button when
   the page scrolls. */
let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  document.addEventListener('click', (e) => { if (openGroup && !openGroup.contains(e.target as Node)) hideCopyCard(openGroup); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openGroup) hideCopyCard(openGroup, true); });
  const follow = () => { if (openGroup) placeBelow(openGroup); };
  addEventListener('scroll', follow, true);
  addEventListener('resize', follow);
}

/* The plain-HTML buttons (the past-paper and topic pages render one per question at build time, too many for an
   island each) are run from here: one listener for the page. The group sits next to its "Ask Kernel" button, inside
   a .kx-ask-pair, and reads that button's data-kernel for the question. */
export function listenForElsewhere(): () => void {
  const onClick = (e: MouseEvent) => {
    const go = (e.target as Element | null)?.closest?.('.kx-else.html .kx-else-go');
    const group = go?.closest<HTMLElement>('.kx-else');
    if (!group) return;
    const raw = group.closest('.kx-ask-pair')?.querySelector('[data-kernel]')?.getAttribute('data-kernel');
    let context: KContext | undefined;
    try { context = raw ? JSON.parse(raw) : undefined; } catch { /* malformed: ask without it */ }
    showCopyCard(group, { prompt: (inPicture) => askPrompt({ ask: QUESTION_ASK, context, inPicture }), context });
  };
  document.addEventListener('click', onClick);
  return () => document.removeEventListener('click', onClick);
}
