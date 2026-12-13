/* The visual equation editor: MathLive's <math-field>, with its on-screen maths keyboard for phones (#42).
   It is large (about 230 KB gzipped), so nothing imports this file directly: the equation panel loads it with
   import() the first time a student opens it, and the service worker keeps the chunk for offline use after that.

   MathLive draws with the KaTeX fonts, which the site already bundles for Kernel (katex.min.css). So fontsDirectory
   is null (no second copy of the fonts, no requests to a folder that isn't there) and the keyboard's click sounds
   are off. MathLive ships mhchem, so \ce{...} can be edited in the field as well as typed in the text box. */
import 'katex/dist/katex.min.css';
import '../../styles/mathfield.css';
import { MathfieldElement } from 'mathlive';
import { LAYOUTS } from './mathKeyboard';

MathfieldElement.fontsDirectory = null;
MathfieldElement.soundsDirectory = null;
// our own keys, built for IAL answers (mathKeyboard.ts), in place of MathLive's general-purpose ones
try { window.mathVirtualKeyboard.layouts = LAYOUTS; } catch { /* the keyboard falls back to MathLive's own */ }

/** A field holding `latex`, ready to go into the page. */
export function makeField(latex: string, label: string): MathfieldElement {
  const mf = new MathfieldElement();
  mf.value = latex;
  mf.smartFence = true;
  // the keyboard comes up by itself on a touch screen; elsewhere the field's own keyboard button shows it
  mf.mathVirtualKeyboardPolicy = 'auto';
  mf.setAttribute('aria-label', label);
  return mf;
}

/** What the field holds, as LaTeX KaTeX can set: MathLive's own macros expanded, empty slots dropped. */
export function latexOf(mf: MathfieldElement): string {
  return mf.getValue('latex-expanded').replace(/\\placeholder(?:\[[^\]]*\])?\{\}/g, '').trim();
}

/* The on-screen keyboard is laid over the bottom of the page, so on a phone it covered the panel's own field and
   "Put it in" button, and the page couldn't scroll them back up. While it shows, the page gets that much room at
   the bottom and the panel is scrolled to sit just above it. Returns the clean-up for when the panel closes. */
export function keepAbove(panel: HTMLElement): () => void {
  const kb = window.mathVirtualKeyboard;
  const body = document.body;
  const was = body.style.paddingBottom;
  const fit = () => {
    const h = kb.visible ? kb.boundingRect.height : 0;
    body.style.paddingBottom = h ? `${h}px` : was;
    if (!h) return;
    const gap = panel.getBoundingClientRect().bottom - (window.innerHeight - h - 8);
    // on the redesigned pages the canvas, not the window, scrolls while a side window is open (flat.css)
    const c = document.querySelector<HTMLElement>('.flat .canvas');
    const scroller = c && getComputedStyle(c).overflowY === 'auto' ? c : window;
    if (gap > 0) scroller.scrollBy({ top: gap, behavior: 'smooth' });
  };
  kb.addEventListener('geometrychange', fit);
  return () => { kb.removeEventListener('geometrychange', fit); body.style.paddingBottom = was; };
}

/** Puts the on-screen keyboard away (it lives outside the panel, so closing the panel doesn't hide it). */
export function hideKeyboard() {
  try { window.mathVirtualKeyboard?.hide(); } catch { /* no keyboard was shown */ }
}
