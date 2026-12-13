/* Speculation rules for the flat shell: when someone holds the pointer on a link (or presses it), Chromium browsers
   start rendering that page in the background, so the click lands on a page that's already drawn. Without this, a
   past paper kept the old page frozen for almost a second while it loaded (measured 2026-12-13).
   "moderate" means about 200 ms of hover, or pointerdown, and the browser keeps only a couple of these at once.
   Links that leave the page (PDFs, downloads, new tabs) and the JSON the AI reads are left out.
   Other browsers ignore the script. It's inline, so the layout adds its hash to the CSP (src/lib/cspInline.ts). */
export const SPECULATION_RULES = JSON.stringify({
  prerender: [{
    source: 'document',
    where: {
      and: [
        { href_matches: '/*' },
        { not: { href_matches: ['/*.pdf', '/*.json', '/*.txt', '/kernel/*'] } },
        { not: { selector_matches: '[download], [target="_blank"], [rel~="nofollow"], [data-no-prerender]' } },
      ],
    },
    eagerness: 'moderate',
  }],
});
