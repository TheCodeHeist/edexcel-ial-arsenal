/* "Continue in Claude / ChatGPT / Gemini": when Kernel can't answer (the student's free allowance is used up, say),
   the student can take the chat to an AI app they already pay for. Their subscription works only inside that app,
   so the site can't call it; instead the whole question goes with them: what they asked, the recent chat, links to
   the question's and mark scheme's images, and /llms.txt for anything else. It is copied to the clipboard and,
   where the app takes one, put in the link too (ChatGPT's ?q= is documented; Claude's has come and gone, so the
   copy is the dependable route). */
import type { KChat } from './store.svelte';

export interface HandoffApp { id: string; name: string; open: (prompt: string) => string }

/* Long links get cut off or refused, so past this the app opens empty and the student pastes. */
const MAX_LINK = 6000;
const withQ = (base: string) => (p: string) => {
  const u = `${base}${encodeURIComponent(p)}`;
  return u.length <= MAX_LINK ? u : base.replace(/\?.*$/, '');
};

export const HANDOFF_APPS: HandoffApp[] = [
  { id: 'claude', name: 'Claude', open: withQ('https://claude.ai/new?q=') },
  { id: 'chatgpt', name: 'ChatGPT', open: withQ('https://chatgpt.com/?q=') },
  { id: 'gemini', name: 'Gemini', open: () => 'https://gemini.google.com/app' },
];

const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n) + ' …' : t);

/** The chat as one message a different AI can pick up from. */
export function handoffPrompt(chat: KChat): string {
  const abs = (u: string) => new URL(u, location.origin).href;
  const msgs = chat.messages.filter((m) => m.text.trim() || m.photo);
  const lastUser = msgs.findLastIndex((m) => m.role === 'user');
  const ask = lastUser >= 0 ? msgs[lastUser] : null;
  const before = msgs.slice(Math.max(0, lastUser - 6), Math.max(0, lastUser)).filter((m) => m.text.trim());
  const cx = chat.context;
  const out: string[] = ['I am revising for Edexcel International A Level exams, using the free site Edexcel IAL Arsenal. Please carry on helping me here.'];
  if (cx) {
    out.push(`\nThe question: ${cx.title}${cx.subtitle ? ` (${cx.subtitle})` : ''}, ${cx.marks} mark${cx.marks === 1 ? '' : 's'}. ${abs(cx.href)}`);
    if (cx.qp.length) out.push(`Images of the question as printed (please open them):\n${cx.qp.map(abs).join('\n')}`);
    if (cx.ms.length) out.push(`Images of the official mark scheme (use it to mark and explain; don't invent marks):\n${cx.ms.map(abs).join('\n')}`);
    else if (cx.noMs) out.push('Pearson has not published the mark scheme for this paper yet.');
    if (cx.answer) out.push(`Multiple-choice key from the mark scheme: ${cx.answer}`);
  }
  if (before.length) {
    out.push('\nOur chat so far, with the site\'s AI helper:');
    for (const m of before) out.push(`${m.role === 'user' ? 'Me' : 'Helper'}: ${clip(m.text.trim(), 1200)}`);
  }
  if (ask) {
    out.push(`\nMy question now: ${ask.text.trim()}`);
    if (ask.photo) out.push('(I had attached a photo there. I will attach it again here.)');
  }
  out.push(`\nIf you can browse the web, ${abs('/llms.txt')} explains how to find past papers, mark schemes and topic questions on the site.`);
  return out.join('\n');
}

/** Copies the prompt (best effort) and opens the app in a new tab. Call it from a click, or pop-ups get blocked. */
export async function handOff(app: HandoffApp, chat: KChat): Promise<boolean> {
  const p = handoffPrompt(chat);
  // open first, while the click still counts as the student's: awaiting the clipboard can lose that
  window.open(app.open(p), '_blank', 'noopener');
  try { await navigator.clipboard.writeText(p); return true; } catch { return false; }
}
