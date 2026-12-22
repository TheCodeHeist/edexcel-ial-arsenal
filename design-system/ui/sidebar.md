# Sidebar

`src/components/ui/sidebar/`. A window docked beside the page on the redesign, so the page and the window are read
side by side. The question list docks on the left, and Kernel or the formula booklet on the right (one of the two at
a time, with tabs to switch). On a phone, a tablet or a narrow window there is no room to dock: the same window opens
as a dropdown, a pop-up or a drawer instead.

## What the primitive does

Every docked window behaves the same way, so these are written once, in `dock.ts`:

- **Room to dock:** `roomFor(edge)`. Only on the redesign, on a desktop, and in a window at least `DOCK_MIN[edge]`
  wide (1024px on the left, 1100px on the right). The boot scripts make room before first paint by the same numbers
  (`arsenalDockMin`, pasted in by `lib/bootScript.ts`).
- **Docking:** `dock(attr, on)` turns on the `<html>` attribute that makes the page give way (`data-explorer`,
  `data-booklet-docked`). Docking makes the canvas the page's scroller, so the reading position is carried across:
  hiding the window never jumps the page.
- **Lining up:** `lineUp(prop)` keeps the window's top level with the canvas's, below the contribute ribbon if it's
  showing.
- **Resizing:** `resizer({ edge, box, set, done })` drags the gutter, or moves it with ← and → (24px, 80px with Shift).
  The arrow pointing away from the window makes it wider. `done` keeps the width the window really got: with both
  windows docked, the page caps them, and the next drag has to start from what the student sees.
- **The handle:** `<Sidebar.Resize>`, the whole gutter between the window and the canvas, with a grip in its middle
  on hover, focus or drag.

What each window chooses stays with it: which app is on the right and its width (`lib/ui/sideWindow.svelte.ts`);
the question list's side/dropdown/hidden choice and its width (`lib/papers/explorerDock.ts`).

## Using it

```svelte
<script lang="ts">
  import * as Sidebar from '../ui/sidebar';
  import { side, sideResize } from '../../lib/ui/sideWindow.svelte';
  let box = $state<HTMLElement>();
  const resize = sideResize(() => box);
</script>

<div bind:this={box} class="…">
  <Sidebar.Resize edge="right" label="Resize the booklet (left and right arrow keys)" dragging={side.dragging}
    aria-valuenow={side.w || undefined} onpointerdown={resize.drag} onkeydown={resize.key} />
  …
</div>
```

| Resize prop | What it does |
|---|---|
| `edge` | The side of the page the window is on (`left` or `right`). The handle sits in the gutter on its other side. |
| `label` | "Resize the … (left and right arrow keys)". |
| `dragging` | Shows the grip while a drag is on. |
| `class` | The window's own class for it, if its page shows or hides it (`pq-ex-resize`). |
| anything else | `onpointerdown`, `onkeydown`, `aria-value*`, `data-*` pass through. Leave the handlers out when the page handles the presses itself (the question list is drawn without JavaScript; `explorerDock.ts` listens on the document). |

A new docked window uses these. Never write `role="separator"` by hand: the build fails on a new one.

## How it looks

- The gutter is `--ui-gutter` wide (10px; the redesign sets it to `--gap`). The grip is a 4px pill in `--rim`, which
  turns `--accent` and grows on hover, focus or drag.
- Where the windows sit, and how the canvas gives way, is page layout, in `flat.css` (`data-explorer`,
  `data-booklet-docked`).
