# Alert Dialog

`src/components/ui/alert-dialog/`. Stops the student to ask one question before something that can't be taken back,
or that is slow or leaves the page. It is a [Dialog](dialog.md) with a fixed shape: a title, a line or two of why,
and two buttons. It replaces the browser's own `confirm()`, which can't be styled, has no phone form and freezes the
page. The build fails on a new `confirm()` or `alert()` (`scripts/ui-check.mjs`).

## When to use it

- Before something that **can't be undone**: replacing the answers on this paper with the ones from a saved copy.
- Before something **slow or heavy** the student might not expect: making a PDF of 400 questions.
- Before **leaving the page** loses something: switching design during a mock clears its self-marks.
- **Not** when the action can be undone. Do it and offer Undo on a [Toast](toast.md) instead. Clearing the pen pad,
  removing a photo and clearing a paper's answers all work that way.
- Not for a form or a choice between several things. That is a [Dialog](dialog.md).

## Using it

Most code asks and waits for the answer:

```ts
import { ask } from '../ui/alert-dialog';

if (!(await ask({
  title: 'Replace your answers?',
  description: "The copy has answers for 3 parts you've already answered here. Loading it replaces yours with the copy's.",
  confirm: 'Use the copy', cancel: 'Keep mine', tone: 'danger',
}))) return;
```

`ask()` resolves `true` for the go-ahead button and `false` for every way of backing out. It works from plain TS
(`src/lib/layoutChoice.ts` uses it), and loads its window only when a question is asked.

When the question belongs in a Svelte view's markup, use the component:

```svelte
<AlertDialog bind:open title="Clear the pad?" confirm="Clear" tone="danger" onConfirm={clear} />
```

| Prop | What it does |
|---|---|
| `title` | The question, short: "Make a big PDF?" |
| `description` | What will happen, in a sentence or two. Children can add more (a list of what goes). |
| `confirm` | The go-ahead button. Says what it does ("Make the PDF", "Switch design"), never "OK" or "Yes". |
| `cancel` | The back-out button. Default "Cancel"; say what staying means when that helps ("Keep mine", "Stay here"). |
| `tone` | `danger` when something is lost: the go-ahead button turns `--bad` and focus starts on the back-out button. |

## How it behaves

- Everything a Dialog does: top layer, page behind is inert and doesn't scroll, focus goes back to what opened it.
- Centred, narrow (440px), with no ✕. Cancel, Escape, a tap on the backdrop or swiping the sheet away all mean no.
- Focus starts on the go-ahead button, or on the back-out button when `tone="danger"`, so Enter never destroys
  anything by accident.
- **On a phone** it is the same bottom sheet as every Dialog ([drawer rules](drawer.md)). The question and both
  buttons sit together at the top of the sheet, so all of it is in view while the sheet rests half-way.
- Screen readers hear it as an alert dialog (`role="alertdialog"`), with the title as its name.

## How it looks

Everything is centred, read top to bottom like a question you have to answer:

1. An icon chip (48px, squircle): a question mark on `--accent-soft`, or a warning triangle in `--bad` on a 14%
   `--bad` tint for `tone="danger"`.
2. The title in the display serif (PT Serif, 21px), balanced over two lines if it wraps.
3. The description in `--muted`, 14.5px, at most two or three lines.
4. The two buttons side by side at equal width, back-out on the left, go-ahead on the right. The go-ahead is the
   accent button, or `--bad` for danger.

No header rule, no footer rule: it's one small card. The surface is the overlay tokens, like every Dialog, so the
palettes, glass, the flat redesign and high contrast all work without rules of its own.
