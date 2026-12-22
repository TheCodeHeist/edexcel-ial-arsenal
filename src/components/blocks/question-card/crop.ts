/* What the question card's pieces share: a crop's address and printed size, and the words a crop is read out as.
   Crops are 150 dpi; at 96 px per inch they come out the size of the printed page. --w carries that width to the
   CSS, so the question-size buttons can scale every crop by the same amount (question-card.css). */
import { CROPS_BASE } from '../../../lib/papers/crops';

/** A question or mark-scheme picture: the registry's Crop, or the smaller one a mock or the bank loads. */
export interface CropLike { src: string; w: number; h: number }

/** One part's mark scheme: its rows (crops), and the letter for a multiple-choice part. */
export interface MsPart { label: string; kind?: string; answer?: string; ms: CropLike[] }

/** A topic chip under a part. */
export interface TopicLike { id: string; short: string; text?: string }

export function cropAttrs(c: CropLike) {
  const width = Math.round((c.w * 96) / 150);
  return { src: `${CROPS_BASE}/${c.src}`, width, height: Math.round((c.h * 96) / 150), style: `--w:${width}px` };
}

/** A part's crop read out by a screen reader: the extracted text when there is some, cut to a sentence's length. */
export function partAlt(label: string, text?: string, idx = 0) {
  if (idx > 0) return `Question ${label} (continued)`;
  const clean = text?.replace(/\s+/g, ' ').trim();
  return clean ? `Question ${label}: ${clean.length > 260 ? `${clean.slice(0, 257)}…` : clean}` : `Question ${label}`;
}

export const marksText = (m: number) => `${m} mark${m === 1 ? '' : 's'}`;
