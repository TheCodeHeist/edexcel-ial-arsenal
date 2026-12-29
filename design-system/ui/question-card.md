# Question card (block)

`src/components/blocks/question-card/`. One exam question as printed, wherever questions show: a paper, a topic
page, the question bank, a mock. A surface [Card](card.md) holding the question's header, its crops of the printed
page part by part, its topics, and its mark scheme. Before this there were seven hand-written copies (the paper page,
two topic pages, the bank, three in the mock); now a change to how a question looks lands on all of them.

The pieces come in Svelte (the bank, mocks) and Astro (paper and topic pages), with the same names and props.

```svelte
<script lang="ts">
  import * as QuestionCard from '../blocks/question-card';
</script>

<QuestionCard.Root on={i === cur} data-kq={key}>
  <QuestionCard.Head title="Question 3" href="#q3" marks={4} sizer={flat}>
    <Badge>MCQ</Badge>                       <!-- anything the page adds: badges, Ask Kernel, a score box -->
  </QuestionCard.Head>
  <QuestionCard.Crops crops={q.stem} />
  {#each q.parts as part}
    <QuestionCard.Part>
      <QuestionCard.Crops crops={part.qp} alt={`Question ${part.label}`} />
      <QuestionCard.Topics topics={part.topics} base="/papers/physics/topics" />
    </QuestionCard.Part>
  {/each}
  <QuestionCard.MarkScheme parts={q.parts} notes={q.msNotes} labels={q.parts.length > 1} />
</QuestionCard.Root>
```

```astro
---
import QuestionCard from '../blocks/question-card/Root.astro';
import QuestionHead from '../blocks/question-card/Head.astro';
import Crops from '../blocks/question-card/Crops.astro';
import MarkScheme from '../blocks/question-card/MarkScheme.astro';
---
<QuestionCard id="q3" data-kinds="mcq">
  <QuestionHead title="Question 3" href="#q3" marks={4} sizer />
  <Crops crops={q.stem} />
  <MarkScheme missing={!paper.source.ms} parts={q.parts} notes={q.msNotes} />
</QuestionCard>
```

| Piece | What it draws |
|---|---|
| `Root` | The card (`li.qcard`, from `cardClass()`). `on` marks the one question a paged view shows. Other attributes (`id`, `data-kq`, `data-kinds`) pass through. |
| `Head` | `title` (a link with `href`), `marks` ("4 marks"; leave it out where a score shows instead), the page's extras in its slot, and `sizer`: the question-size buttons, last. |
| `Crops` | Crops of the printed page at printed size, each with `--w` so the size buttons can scale them. `alt` is the same words for each, or a function of the crop's place. |
| `Part` | One part's block. `hit` (Svelte) marks a part a bank search matched. |
| `PartText` (Astro) | A part's extracted words under its crops, for search and screen readers. |
| `Topics` | The part's spec points as chips, linking under `base`. |
| `MarkScheme` | Each part's rows (`labels` shows the part's label above them), the letter for a multiple-choice part, then the examiners' notes. Folded under a "Mark scheme" button (`summary` changes its words); Svelte also has `as="section"` (open under a heading, a mock being marked) and `as="bare"` (a card that is only the mark scheme). `missing` gives the "not published yet" line. |
| `Sizer` | The − 100% + buttons on their own, if a page needs them outside a header. |

`crop.ts` has the helpers the pages share: `cropAttrs()` (address and printed size), `partAlt()` (a crop's words for
a screen reader, from the extracted text) and `marksText()`.

## Question size

`sizer` puts the − 100% + buttons in the header: a question can grow to 150% of print size (the crops are cut at
150 dpi, so anything bigger would blur), never wider than the card. One choice serves every question on every page
and is kept (`src/lib/papers/cropSize.ts`); the paper and topic pages set it before the page is drawn. The redesign
only: Classic has no style for them, and phones hide them (a tap enlarges a question there instead).

## Rules

- Keep the class names. The page scripts find questions by them: `.qcard` (question tree, type filter, resume,
  Kernel, Solve mode), `.qcard.on`, `img.crop` (the crop zoom), `.ms` and `.ms-section` (what counts as a mark scheme).
- Never write a question's header, mark-scheme rows or crops by hand (`class="qhead"`, `class="ms-part"`,
  `<img class="crop">`): the build fails on a new one. The Solve-mode pad's own pictures (`InkPad`, `PartAnswer`)
  are not question cards and stay as they are.
- Credit stays on the page: every page that shows these cards names and links where the papers came from (AGENTS.md
  rule 4). The card doesn't, because one page shows many.
- The look: the card is a surface card; the crops are white scans, inverted in dark mode; the mark scheme opens from a
  pill button in the redesign and from a line of accent text in Classic, a full-width button on touch screens.
