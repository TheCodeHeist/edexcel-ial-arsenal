import type { Crop, Part } from './types';

/* Question and mark-scheme crops live in a separate repo, TheCodeHeist/edexcel-ial-arsenal-data, served by
   GitHub Pages; pipeline/publish.py puts them there. Keeping ~1.3 MB of images per paper out of this repo
   keeps the site's own history and deploys small. */
export const CROPS_BASE = 'https://thecodeheist.github.io/edexcel-ial-arsenal-data';

/** Full URL of a crop, e.g. …/physics/WPH14_2026_06/q13_b_i.webp */
export function cropUrl(crop: Crop): string {
  return `${CROPS_BASE}/${crop.src}`;
}

/** The crops to show for a part under its lead-in. Usually all of them; but when a part sits inside the lead-in
    (one diagram holding several MCQs, cut into one part per row, e.g. WBI11 Jan 2019 1(b)), the lead-in already
    shows the part with its boxes, so printing its row again would only repeat it. */
export function ownCrops(part: Pick<Part, 'qp' | 'intro'>): Crop[] {
  const inside = (c: Crop) => (part.intro ?? []).some((i) => i.region.page === c.region.page
    && c.region.y0 >= i.region.y0 - 1 && c.region.y1 <= i.region.y1 + 1);
  return part.qp.filter((c) => !inside(c));
}
