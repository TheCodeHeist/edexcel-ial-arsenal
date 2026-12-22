# Ask pair (block)

`src/components/blocks/ask-pair/`. "Ask Kernel" and, beside it, the small button that copies the same question for
the student's own Claude, ChatGPT or Gemini (`AskElsewhere`). The two always ask about the same thing.

```astro
<AskPair kernel={questionContext(p, q, s.id, unit?.title)} />      <!-- AskPair.astro: plain HTML, many per page -->
```

```svelte
<AskPair onask={askWhy} label="Ask Kernel about this" prompt={(as) => askPrompt({ ask, context: ctx, as })} context={ctx} />
```

- The Astro form puts the question in `data-kernel`. Kernel's page script opens a chat from it, and
  `listenForElsewhere()` in `lib/kernel/handoff.ts` reads it for the copy.
- It sits at the end of its row (`margin-left:auto`).

The labs' copies (mechanics, stats) are left as they are while the labs are on hold. A `kx-ask-pair` written by
hand anywhere else fails the build.
