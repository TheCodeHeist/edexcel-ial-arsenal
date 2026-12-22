# Credit note (block)

`src/components/blocks/credit-note/`. The note on a page that says where its papers, questions or links came from.
Every page that shows Pearson's questions credits PaperLords and Physics & Maths Tutor with a link (AGENTS.md
rule 4). `<Sources />` writes both names and links, so nobody types the addresses by hand.

```astro
---
import CreditNote from '../components/blocks/credit-note/CreditNote.astro';
import Sources from '../components/blocks/credit-note/Sources.astro';
---
<CreditNote>The questions are © Pearson Education Ltd, shared for free by <Sources />.</CreditNote>      <!-- Classic -->
<CreditNote variant="line">Questions and mark schemes © Pearson Education Ltd, shared for free by <Sources />.</CreditNote>
```

- `card` (default): Classic's quiet card above or below a list.
- `line`: the redesign's footer line, a hairline rule and small muted text at the end of the page.
- The wording is the page's own. Keep saying what the page does with the papers, and keep the thank-you.
- Code that needs the names as text (a PDF footer, Kernel) reads `PAPER_SOURCES` from the block's `index.ts`.

It is hidden in print on Classic pages, as before. `pp-credit`, `pq-credit` or `credit-note` written by hand fails
the build.
