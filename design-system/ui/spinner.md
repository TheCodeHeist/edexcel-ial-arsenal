# Spinner

`src/components/ui/spinner/`. A turning ring that says "working on it" when we can't say how long it will take:
Kernel marking an answer, a recording being turned into text, a calculator engine loading.

```svelte
<script lang="ts">import { Spinner } from '../ui/spinner';</script>

<button class="btn primary" aria-busy={busy}>{#if busy}<Spinner />Marking 3/10 · Stop{:else}Mark whole paper{/if}</button>
<Spinner size="lg" />                       <!-- on a panel, next to words that say what's loading -->
<Spinner label="Loading the graph" />       <!-- alone: screen readers hear the label -->
```

| Prop | What it does |
|---|---|
| `size` | `sm` 14px (default: in a button or a line of text), `md` 20px, `lg` 28px (a panel that's loading). |
| `label` | Only when nothing on screen says what's loading. It makes the spinner a status that is read out. |

## How it looks

- `sm` and `md`: a ring in `currentColor` with one side open, so it takes the colour of the button or text it's in.
- `lg`: a faint `--line` ring with an `--accent` arc.
- One turn every 0.8s. Under reduced motion it turns slowly (2.4s) rather than stopping, because a still ring looks
  like nothing is happening.

## When not to use it

- When the shape of what's coming is known (an answer box, a list, a picture): use a [Skeleton](skeleton.md), so the
  page doesn't jump when it arrives.
- When progress can be counted: say it in words ("Marking 3/10").
- Never draw a spinner by hand in a feature. There used to be four copies (Kernel's mic, the paper's Mark button,
  each part's Check button, the Graph Lab).
