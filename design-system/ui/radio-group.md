# Radio Group

`src/components/ui/radio-group/`. Pick one of a few, where the choice is an answer or a value: the MCQ letters. When
the choice switches a view or filters a list, it is a [Toggle Group](toggle-group.md) instead.

- Round bubbles on the field's surface and rim. Chosen, a bubble fills with `--accent`; an empty one shows a dot in
  `--accent-ink`. `size="lg"` (46px) is the MCQ answer, made to be tapped.
- After marking, `tone="good"` (the right answer) and `tone="bad"` (a wrong pick) tint it, and colour-blind mode adds
  ✓ and ✕.
- One Tab stop: the arrow keys move and choose, and typing an item's first letter jumps to it (A–D).
- `deselectable`: choosing the chosen one again clears it (taking back an MCQ answer).

```svelte
<script lang="ts">
  import * as RadioGroup from '../ui/radio-group';
</script>

<RadioGroup.Root label="Answer to 3(a)" value={pick} deselectable onValueChange={(l) => save(l)}>
  {#each ['A', 'B', 'C', 'D'] as l (l)}
    <RadioGroup.Item value={l} size="lg" tone={right(l) ? 'good' : wrong(l) ? 'bad' : undefined}>{l}</RadioGroup.Item>
  {/each}
</RadioGroup.Root>
```

`bind:value` works too. Never write `role="radio"` or `type="radio"` by hand: the build fails on a new one. The
contribution form's kind picker still uses hidden native radios (its script reads them); it moves over with that form.
