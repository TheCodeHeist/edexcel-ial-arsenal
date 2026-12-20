# Toast

`src/components/ui/toast/`. A short note at the bottom of the screen that something happened. It goes away by
itself and never blocks the page. With an **Undo** button it is how the site lets a student take back what they
just did.

## When to use it

- Something happened that the student can't see on the page, or might miss: "Photo removed.", "Pad cleared.",
  "Eraser. Hold the side button and tap again to go back."
- Something they did can be taken back. **Do it straight away and offer Undo on a toast.** Don't ask "Are you sure?"
  first: that's an extra tap for everyone who meant it, and people stop reading those boxes.
- News about the whole site that can wait for the student: "The site has been updated", which stays until answered.
- Not for a question that has to be answered before going on, or for something that can't be undone. That is an
  [Alert Dialog](alert-dialog.md).
- Not for an error inside a form or next to the thing that failed. Put that next to the thing, where it's read.
- Not for "Copied" on a copy button. The button itself says so, where the student is looking.

## Using it

```ts
import { toast } from '../ui/toast';

toast('Photo removed.', { action: { label: 'Undo', run: putItBack } });
toast('Pen only: fingers scroll.', { id: 'ink-hint' });           // replaces the last hint instead of stacking
toast('Could not save.', { tone: 'bad' });
toast('The site has been updated. …', {                           // stays until answered, across page swaps
  duration: Infinity, keep: true,
  action: { label: 'Refresh', run: refresh },
  cancel: { label: 'Later' },
});
```

It is plain TS, so Svelte components, Astro scripts and `src/lib` code all call the same function. There is no
`<Toaster>` to put on the page: the region makes itself the first time.

| Option | What it does |
|---|---|
| `action` | The main button (`label`, `run`). The toast closes when it's pressed. |
| `cancel` | A quieter second button that only closes it ("Later"). |
| `duration` | How long it stays, in ms. Default 4 s, 8 s with an action, longer for long text. `Infinity`: until answered. |
| `tone` | `bad` (the words turn `--bad`) or `good` (`--good`). Leave it out for most toasts. |
| `id` | A toast with the same id replaces the one showing. Use it for hints that repeat. |
| `keep` | Stays when a soft page swap changes the page. Only for news about the whole site. |
| `onClose` | Runs once when it goes, however it goes. |

## How it behaves

- At the bottom in the middle, in the browser's top layer (the popover API), so nothing covers it and it needs no
  z-index. It sits above the phone's tab bar and anything else fixed to the bottom that is marked
  `data-toast-avoid` (the pen's toolbar). In the labs, whose controls run along the bottom, toasts come from the top.
- At most three show at once; the oldest goes first.
- Its timer stops while the pointer is over it, while focus is in it, and while the tab is hidden, so a student who
  is reaching for Undo never has it vanish under their finger.
- Swipe it sideways, or press Escape with focus on it, to dismiss it.
- Screen readers hear it: the region is a polite live region. Its buttons are ordinary buttons a keyboard can reach.
  It never takes focus.
- When a soft page swap changes the page, toasts about the old page go (their Undo would act on a page that is
  gone), unless they were made with `keep`.
- It springs in and fades out. Under reduced motion it just appears and goes.

## Undo, done properly

The Undo must put back exactly what was taken, and nothing drawn or typed since should be lost:

- Keep what was removed and where it was, and put it back there (a photo goes back to its place in the row).
- If the student has added things since, put the old things back alongside them (the pen pad puts cleared strokes
  back under anything drawn after).
- If the page or paper has changed since, the Undo does nothing (`clearAnswers()` checks the paper).

## Words

Say what happened, in the past tense, with a full stop: "Pad cleared." The button says what it does: "Undo",
"Refresh". No "Success!", no exclamation marks.
