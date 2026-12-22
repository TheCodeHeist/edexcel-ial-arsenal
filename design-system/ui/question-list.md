# Question list (block)

`src/components/blocks/question-list/`. The window of questions beside a paper, a topic, a search or a mock: its
head, its list, and the dimmed page behind it on a phone. On a desktop it can dock as a window of its own left of
the page. Docking, dropping down and resizing are `lib/papers/explorerDock.ts`'s, through the `data-ex-*`
attributes, so the paper and topic pages work without hydrating the window.

```svelte
<QuestionList.Root label="Mock questions" cap="Questions · 12" title="WPH11 mock" noun="questions">
  <ul class="qt" …>
    <li><QuestionList.Row kind="q" name="Question 1" on twisty expanded marks={8} answered="some" onclick={…} /></li>
  </ul>
  {#snippet foot()}<div class="mk-ex-foot">…</div>{/snippet}
</QuestionList.Root>
```

```astro
<QuestionList slot="side" label="Questions" cap="Questions" title={title} noun="questions">   <!-- Root.astro -->
  <Fragment slot="top"><TypeFilter … /></Fragment>
  <QuestionTree client:load questions={tree} />
</QuestionList>
```

- `Row` `kind`: `q` a question, `p` one of its parts, `tp` a topic's question part or a search result.
- The end of a row shows the score once it's marked (`got`, `max`). Before that it shows a dot for an answer
  written (`answered`: `all` or `some`), a dot for "no mark scheme yet" (`noMs`), and the marks.
- `twisty` draws the arrow of a question with parts; `expanded` turns it.
- Children go between the name and the end: the "asked before" star, a "checking" note, a unit code.
- The arrow keys move between rows; each list keeps its own key handler on the `ul.qt`.

`qt-row` or `pq-ex` written by hand fails the build.
