/* Asking Claude, ChatGPT or Gemini instead of Kernel. Many students already pay for one of these apps, or Kernel's
   free allowance has run out for the day. A subscription works only inside its own app, so the site can't call
   it. Instead the whole question goes with the student: what they asked, the recent chat, links to the question's
   and mark scheme's images, and /llms.txt for anything else. The prompt is copied to the clipboard and, where the
   app takes one, put in the link too. ChatGPT's ?q= is documented. Claude's has come and gone, and Gemini has none,
   so the copy is the dependable route.

   Two places use this: "Carry on there" under a Kernel answer that failed, and the button next to every "Ask Kernel"
   button, which opens the student's default app (picked in Kernel's settings) or any of the others from its menu. */
import type { KChat, KContext } from './store.svelte';

export type HandoffId = 'claude' | 'chatgpt' | 'gemini';
export interface HandoffApp {
  id: HandoffId;
  name: string;
  /** whether the link carries the prompt; when it doesn't, the student pastes it */
  fills: boolean;
  open: (prompt: string) => string;
  /** the app's mark, one path on a 0 0 24 24 box, drawn in currentColor so it follows the site's palette */
  icon: string;
}

/* Long links get cut off or refused, so past this the app opens empty and the student pastes. */
const MAX_LINK = 6000;
const withQ = (base: string) => (p: string) => {
  const u = `${base}${encodeURIComponent(p)}`;
  return u.length <= MAX_LINK ? u : base.replace(/\?.*$/, '');
};

/* The marks: Claude and Gemini from Simple Icons (CC0); OpenAI's from Bootstrap Icons (MIT), scaled from its
   16-unit box. They are the companies' trademarks, shown only to name the app a button opens. */
const CLAUDE = 'm4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z';
const OPENAI = 'M14.949 6.547a3.94 3.94 0 0 0-.348-3.273 4.11 4.11 0 0 0-4.4-1.934A4.1 4.1 0 0 0 8.423.2 4.15 4.15 0 0 0 6.305.086a4.1 4.1 0 0 0-1.891.948 4.04 4.04 0 0 0-1.158 1.753 4.1 4.1 0 0 0-1.563.679A4 4 0 0 0 .554 4.72a3.99 3.99 0 0 0 .502 4.731 3.94 3.94 0 0 0 .346 3.274 4.11 4.11 0 0 0 4.402 1.933c.382.425.852.764 1.377.995.526.231 1.095.35 1.67.346 1.78.002 3.358-1.132 3.901-2.804a4.1 4.1 0 0 0 1.563-.68 4 4 0 0 0 1.14-1.253 3.99 3.99 0 0 0-.506-4.716m-6.097 8.406a3.05 3.05 0 0 1-1.945-.694l.096-.054 3.23-1.838a.53.53 0 0 0 .265-.455v-4.49l1.366.778q.02.011.025.035v3.722c-.003 1.653-1.361 2.992-3.037 2.996m-6.53-2.75a2.95 2.95 0 0 1-.36-2.01l.095.057L5.29 12.09a.53.53 0 0 0 .527 0l3.949-2.246v1.555a.05.05 0 0 1-.022.041L6.473 13.3c-1.454.826-3.311.335-4.15-1.098m-.85-6.94A3.02 3.02 0 0 1 3.07 3.949v3.785a.51.51 0 0 0 .262.451l3.93 2.237-1.366.779a.05.05 0 0 1-.048 0L2.585 9.342a2.98 2.98 0 0 1-1.113-4.094zm11.216 2.571L8.747 5.576l1.362-.776a.05.05 0 0 1 .048 0l3.265 1.86a3 3 0 0 1 1.173 1.207 2.96 2.96 0 0 1-.27 3.2 3.05 3.05 0 0 1-1.36.997V8.279a.52.52 0 0 0-.276-.445m1.36-2.015-.097-.057-3.226-1.855a.53.53 0 0 0-.53 0L6.249 6.153V4.598a.04.04 0 0 1 .019-.04L9.533 2.7a3.07 3.07 0 0 1 3.257.139c.474.325.843.778 1.066 1.303.223.526.289 1.103.191 1.664zM5.503 8.575 4.139 7.8a.05.05 0 0 1-.026-.037V4.049c0-.57.166-1.127.476-1.607s.752-.864 1.275-1.105a3.08 3.08 0 0 1 3.234.41l-.096.054-3.23 1.838a.53.53 0 0 0-.265.455zm.742-1.577 1.758-1 1.762 1v2l-1.755 1-1.762-1z';
const GEMINI = 'M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81';

export const HANDOFF_APPS: HandoffApp[] = [
  { id: 'claude', name: 'Claude', fills: true, open: withQ('https://claude.ai/new?q='), icon: CLAUDE },
  { id: 'chatgpt', name: 'ChatGPT', fills: true, open: withQ('https://chatgpt.com/?q='), icon: OPENAI },
  { id: 'gemini', name: 'Gemini', fills: false, open: () => 'https://gemini.google.com/app', icon: GEMINI },
];
/** OpenAI's mark is drawn on a 16-unit box; the others on 24. */
export const iconBox = (a: HandoffApp) => (a.id === 'chatgpt' ? '0 0 16 16' : '0 0 24 24');
export const handoffApp = (id: string | null | undefined) => HANDOFF_APPS.find((a) => a.id === id) ?? HANDOFF_APPS[0];

/* The student's default app, for the one-click button. Kept in this browser, like the rest of Kernel's settings. It
   is also mirrored onto <html data-ask-app> so the buttons, many of them plain HTML, can show its mark with CSS. */
const PREF_KEY = 'arsenal-ask-app';
export function getAskApp(): HandoffId {
  try { return handoffApp(localStorage.getItem(PREF_KEY)).id; } catch { return 'claude'; }
}
export function setAskApp(id: HandoffId) {
  try { localStorage.setItem(PREF_KEY, id); } catch { /* storage blocked */ }
  showAskApp();
  dispatchEvent(new Event('arsenal-ask-app'));
}
/** Marks the plain-HTML buttons with the default app: its logo by CSS, its name here. */
export function showAskApp() {
  const app = handoffApp(getAskApp());
  document.documentElement.dataset.askApp = app.id;
  for (const b of document.querySelectorAll('.kx-else.html .kx-else-go')) {
    b.setAttribute('aria-label', `Ask ${app.name}`);
    b.setAttribute('title', `Ask ${app.name} instead (opens in a new tab)`);
  }
}

const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n) + ' …' : t);
const abs = (u: string) => new URL(u, location.origin).href;
const INTRO = 'I am revising for Edexcel International A Level exams, using the free site Edexcel IAL Arsenal.';

/** What a different AI needs to know about a past-paper question. */
function contextLines(cx: KContext): string[] {
  const out = [`\nThe question: ${cx.title}${cx.subtitle ? ` (${cx.subtitle})` : ''}, ${cx.marks} mark${cx.marks === 1 ? '' : 's'}. ${abs(cx.href)}`];
  if (cx.qp.length) out.push(`Images of the question as printed (please open them):\n${cx.qp.map(abs).join('\n')}`);
  if (cx.ms.length) out.push(`Images of the official mark scheme (use it to mark and explain; don't invent marks):\n${cx.ms.map(abs).join('\n')}`);
  else if (cx.noMs) out.push('Pearson has not published the mark scheme for this paper yet.');
  if (cx.answer) out.push(`Multiple-choice key from the mark scheme: ${cx.answer}`);
  return out;
}

const llms = () => `\nIf you can browse the web, ${abs('/llms.txt')} explains how to find past papers, mark schemes and topic questions on the site.`;

/** A fresh question for another AI: about a past-paper question, or about what a lab on the page shows. */
export function askPrompt(o: { ask: string; context?: KContext; page?: { name: string; state?: string } }): string {
  const out = [INTRO];
  if (o.context) out.push(...contextLines(o.context));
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
export function handoffPrompt(chat: KChat): string {
  const msgs = chat.messages.filter((m) => m.text.trim() || m.photo);
  const lastUser = msgs.findLastIndex((m) => m.role === 'user');
  const ask = lastUser >= 0 ? msgs[lastUser] : null;
  const before = msgs.slice(Math.max(0, lastUser - 6), Math.max(0, lastUser)).filter((m) => m.text.trim());
  const out: string[] = [`${INTRO} Please carry on helping me here.`];
  if (chat.context) out.push(...contextLines(chat.context));
  if (before.length) {
    out.push('\nOur chat so far, with the site\'s AI helper:');
    for (const m of before) out.push(`${m.role === 'user' ? 'Me' : 'Helper'}: ${clip(m.text.trim(), 1200)}`);
  }
  if (ask) {
    out.push(`\nMy question now: ${ask.text.trim()}`);
    if (ask.photo) out.push('(I had attached a photo there. I will attach it again here.)');
  }
  out.push(llms());
  return out.join('\n');
}

/** Opens the app in a new tab and copies the prompt (best effort). Call it straight from a click, before any await,
    or the browser blocks the new tab. A prompt still being worked out (a lab reading its graph, say) gets an empty
    tab at once, pointed at the app when the prompt is ready. Resolves to whether the copy worked. */
export async function openIn(app: HandoffApp, prompt: string | Promise<string>): Promise<boolean> {
  // open first, while the click still counts as the student's: awaiting first can lose that
  let text: string;
  if (typeof prompt === 'string') {
    text = prompt;
    window.open(app.open(text), '_blank', 'noopener');
  } else {
    const tab = window.open('about:blank', '_blank');
    text = await prompt;
    if (tab) { tab.opener = null; tab.location.href = app.open(text); }
    else window.open(app.open(text), '_blank', 'noopener');
  }
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export const handOff = (app: HandoffApp, chat: KChat) => openIn(app, handoffPrompt(chat));

/** The short line shown after a click: what the student does next in the other app. */
export function openedNote(app: HandoffApp, copied: boolean): string {
  if (!copied) return app.fills ? `Opened ${app.name} with your question filled in.` : `Opened ${app.name}. Copying didn’t work here, so type your question there.`;
  return app.fills ? `Opened ${app.name}. Your question is also copied: paste it if the box is empty.` : `Opened ${app.name}. Your question is copied: paste it there.`;
}

/** The menu and the note are popovers: the browser draws them above the whole page, so a toolbar that scrolls
    sideways (Graph Lab's, on a phone) or a card can't cut them off or shift them. This pins them under the group's
    buttons, right edges lined up, and shows each one only while it has something to show. Call it after any change. */
export function placeBelow(group: HTMLElement) {
  const r = group.getBoundingClientRect();
  const w = document.documentElement.clientWidth;
  const menuOn = group.classList.contains('open');
  for (const el of group.querySelectorAll<HTMLElement>('.kx-else-menu, .kx-else-note')) {
    const on = el.classList.contains('kx-else-menu') ? menuOn : !menuOn && !!el.textContent?.trim();
    if (typeof el.showPopover === 'function') { // older browsers: CSS alone shows it, in place
      const shown = el.matches(':popover-open');
      if (on && !shown) el.showPopover();
      else if (!on && shown) el.hidePopover();
    }
    if (!on) continue;
    // measured from the left, which every browser agrees on; kept on the screen near either edge
    const left = Math.max(8, Math.min(r.right - el.offsetWidth, w - el.offsetWidth - 8));
    el.style.top = `${Math.round(r.bottom + 6)}px`;
    el.style.left = `${Math.round(left)}px`;
  }
}

/* Plain-HTML "ask elsewhere" buttons (the past-paper and topic pages render one per question at build time, too
   many for an island each) are run from here: one listener for the page. The button group sits next to its "Ask
   Kernel" button, inside a .kx-ask-pair, and reads that button's data-kernel for the question. */
export function listenForElsewhere(): () => void {
  showAskApp();
  const closeAll = (except?: Element | null) => {
    for (const m of document.querySelectorAll<HTMLElement>('.kx-else.html.open')) {
      if (m === except) continue;
      m.classList.remove('open');
      m.querySelector('.kx-else-more')?.setAttribute('aria-expanded', 'false');
      placeBelow(m);
    }
  };
  const note = (group: HTMLElement, text: string) => {
    const n = group.querySelector<HTMLElement>('.kx-else-note');
    if (!n) return;
    n.textContent = text;
    placeBelow(group);
    clearTimeout(Number(n.dataset.t));
    n.dataset.t = String(setTimeout(() => { n.textContent = ''; placeBelow(group); }, 6000));
  };
  const onClick = (e: MouseEvent) => {
    const t = e.target as Element | null;
    const group = t?.closest?.<HTMLElement>('.kx-else.html');
    if (!group) { closeAll(); return; }
    const more = t!.closest('.kx-else-more');
    if (more) {
      const open = !group.classList.contains('open');
      closeAll(group);
      group.classList.toggle('open', open);
      more.setAttribute('aria-expanded', String(open));
      placeBelow(group);
      if (open) group.querySelector<HTMLElement>('.kx-else-menu button')?.focus();
      return;
    }
    const pick = t!.closest<HTMLElement>('[data-ask-app]');
    if (!pick) return;
    const raw = group.closest('.kx-ask-pair')?.querySelector('[data-kernel]')?.getAttribute('data-kernel');
    let context: KContext | undefined;
    try { context = raw ? JSON.parse(raw) : undefined; } catch { /* malformed: ask without it */ }
    const app = handoffApp(pick.dataset.askApp === 'default' ? getAskApp() : pick.dataset.askApp);
    closeAll();
    openIn(app, askPrompt({ ask: QUESTION_ASK, context })).then((ok) => note(group, openedNote(app, ok)));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    const open = document.querySelector('.kx-else.html.open');
    if (!open) return;
    closeAll();
    open.querySelector<HTMLElement>('.kx-else-more')?.focus();
  };
  const onPref = (e: StorageEvent) => { if (e.key === PREF_KEY) showAskApp(); };
  // the menu and note float on the screen, so they follow their buttons when the page scrolls
  const onMove = () => {
    for (const g of document.querySelectorAll<HTMLElement>('.kx-else.html')) {
      if (g.classList.contains('open') || g.querySelector('.kx-else-note')?.textContent) placeBelow(g);
    }
  };
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  addEventListener('storage', onPref);
  addEventListener('scroll', onMove, true);
  addEventListener('resize', onMove);
  return () => {
    document.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    removeEventListener('storage', onPref);
    removeEventListener('scroll', onMove, true);
    removeEventListener('resize', onMove);
  };
}
