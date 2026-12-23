# Popover

`src/components/ui/popover/`. A small window that opens beside the button that opened it, over the page but not
blocking it. On a phone it becomes the same bottom sheet as a [Drawer](drawer.md), by itself.

## When to use it

- Settings or choices tied to one button: the settings gear, the pen's thickness, "Use in your own AI".
- A panel to pick from that the student closes by clicking away: the paper browser.
- Not for something the student has to deal with before going back to the page. That is a [Dialog](dialog.md).
- Not for a list of actions or choices that closes once one is picked (Copy, Delete, …). That is a
  [Dropdown Menu](dropdown-menu.md).

## Anatomy

```svelte
<script lang="ts">
  import * as Popover from '../ui/popover';
  let open = $state(false);
</script>

<Popover.Root bind:open>
  <Popover.Trigger class="btn">Use in your own AI</Popover.Trigger>
  <Popover.Content label="Use this paper in Claude, ChatGPT or Gemini" class="own-card">
    …
    <Popover.Close class="kx-cc-x" />
  </Popover.Content>
</Popover.Root>
```

- **Trigger** opens and closes it, and is what it sits beside. When the button is drawn somewhere else (InkPad's
  toolbar), leave Trigger out and pass `anchor={button}` to Content.
- **Content** is the window. `label` names it for screen readers. `side` (`bottom`, `top`, `left`, `right`) and
  `align` (`start`, `center`, `end`) say where it sits; it flips to the other side when there's only room there, and
  never leaves the screen. When there's little room it scrolls inside itself.
- **Close** is an optional close button. On a phone's sheet it is hidden from sight but stays for keyboards.
- A feature gives the window its width, padding and inner layout through its own class. Never its position,
  z-index, surface or phone form.

## How it behaves

- It sits in the browser's top layer (the popover API), so no toolbar, card or panel can cut it off and it needs no
  z-index. It follows its button when the page scrolls.
- Escape or a press anywhere outside it closes it. A press in a dialog opened from it (an [Alert Dialog](alert-dialog.md)
  asking about a choice made in it) or on a toast doesn't count as outside: the popover waits underneath. Focus goes into it when it opens (to `[data-autofocus]` inside,
  or the window itself) and back to its button when it closes from inside.
- `onOutside(e)` runs just before a press outside closes it. Call `e.preventDefault()` there to keep that press
  from reaching the page as well: InkPad does, so the tap that closes the thickness box doesn't draw a dot.
- **On a phone** it is a bottom sheet with every [Drawer rule](drawer.md): all the way up when it opens, a notch to drag
  or tap, flick or tap outside to close, and it rises while a text field in it has focus. The tap that closes a
  sheet only closes it, so it never opens a link that was under it.

## Plain HTML

For cards drawn without Svelte (the Kernel copy card in `handoff.ts`), call the same code:

```ts
import { openPopover } from '../components/ui/popover/popover';
const handle = openPopover(card, button, { align: 'end', onDismiss: () => close() });
handle.update();       // after the card's content changes size
await handle.close();  // slides or hides it away
```

The card needs the class `ui-popover`; `openPopover` adds the popover attribute and, on a phone, the notch.

## Look

The surface is the overlay tokens (`--overlay-bg`, `--overlay-border`, `--overlay-shadow`), like a Dialog's, so it
follows the redesign, glass off and high contrast without rules of its own. It fades in from just under the button.


The New Design phone lab **Quick Tools** button is an anchored exception: use
`<Popover.Content sheet={false} align="end">` for this compact action list.
Its trigger keeps the usual light dismiss and focus behavior. It is not a
modal, so it does not use the phone Drawer's first snap or a dimmer. The
actions open their own existing experiences after the popover closes.


For the reviewed original phone-lab action card, use the shared
`presentation="lab-quick"` with `sheet={false}`. The first opted-in consumer is
d-Block. This presentation preserves the original solid panel, lighter
shadow, safe visual-viewport anchor (7px under the trigger, room for the
bottom dock), and the 150ms ease fade/4px slide in **and out**. The popover's
top layer remains painted but inert through exit; a returning trigger focus
must not wait for animation or steal focus from an outside action. Reduced
motion closes immediately, and a rapid reopen cancels the old close. The
`onClosed` callback is available to hand off to another tool only after the
popover has released the top layer. Existing anchored popovers, phone sheets,
Classic and wider designs keep their default presentation.
