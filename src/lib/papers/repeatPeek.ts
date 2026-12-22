/* The hover card on a repeat chip ("WPH11 Jan 2021 · Q8", PaperQuestions.astro): the other paper's question where it
   starts, with its marks, so a student can see what the repeat looks like before leaving this paper. The chip carries
   data-peek="<crop path> <w> <h> <marks> <same|alike|part>", packed small because a paper page has dozens of chips;
   this builds the card from it when it opens (ui/hover-card). Styles: papers.css, .rp-*. */
import { CROPS_BASE } from './crops';

const NOTE = { same: 'The same question', alike: 'Built the same way', part: 'Asks the same thing' } as const;

export function repeatPeek(el: HTMLElement): Node | null {
  const [src, w, h, marks, how] = (el.dataset.peek ?? '').split(' ');
  if (!src) return null;
  const m = Number(marks);
  const name = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join('').trim();

  const frag = document.createDocumentFragment();
  const head = document.createElement('span');
  head.className = 'rp-head';
  const b = document.createElement('b');
  b.textContent = name;
  const meta = document.createElement('span');
  meta.className = 'rp-meta';
  meta.textContent = `${m} mark${m === 1 ? '' : 's'} · ${NOTE[how as keyof typeof NOTE] ?? NOTE.same}`;
  head.append(b, meta);

  const crop = document.createElement('span');
  crop.className = 'rp-crop';
  const img = document.createElement('img');
  img.className = 'crop';
  img.src = `${CROPS_BASE}/${src}`;
  img.width = Number(w);
  img.height = Number(h);
  /* Crops are 150 dpi and as wide as the page, so fitted to the card the words would be tiny. Shown at 60% of their
     printed size and cut off on the right (questions start on the left), they can be read. */
  img.style.width = `${Math.round(((Number(w) * 96) / 150) * 0.6)}px`;
  img.alt = '';
  img.decoding = 'async';
  crop.append(img);

  const foot = document.createElement('span');
  foot.className = 'rp-foot';
  foot.textContent = 'Open the paper at this question';
  frag.append(head, crop, foot);
  return frag;
}
