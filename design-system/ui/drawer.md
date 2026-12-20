# Drawer

`src/components/ui/drawer/`. A panel that comes up from the bottom of the screen, on every screen size. It has a
notch at the top to drag it by, it can rest at more than one height (snap points), and it can be swiped or flicked
away. Every [Dialog](dialog.md) becomes this same sheet on a phone. Both run on one engine (`dialog/sheet.ts`), so
every sheet on the site feels the same.

## When to use it

- A short list of actions or choices on a phone, where a thumb is near the bottom: a lab's Tools menu, its mode
  picker.
- Something the student may want to see a little of, or all of: give it snap points.
- Not for a window that only needs to be a sheet on a phone. That is a Dialog, which does it by itself.

## Anatomy

The parts are the Dialog's parts. Only `Content` is different.

```svelte
<script lang="ts">
  import * as Drawer from '../ui/drawer';
  let open = $state(false);
</script>

<Drawer.Root bind:open>
  <Drawer.Content label="Tools and settings">
    <Drawer.Header title="Tools & Settings" />
    <Drawer.Body>…</Drawer.Body>
  </Drawer.Content>
</Drawer.Root>
```

## Snap points

```svelte
<Drawer.Content snapPoints={[0.55, 0.94]} bind:snap>
```

- Each snap point is a height the sheet can rest at: a share of the screen (`0.55`) or pixels (`'320px'`),
  lowest first. It opens at `snap` (default `0`, the lowest). Bind `snap` to follow it or to move it yourself.
- The sheet is as tall as the highest snap point (at most 96% of the screen). At lower points, the rest of it is
  below the screen's edge. Body scrolls inside whatever is showing.
- With no snap points, it is as tall as its content (up to `--sheet-max-h`).

## Moving it

| You do | It does |
|---|---|
| Drag the notch or the header | Follows your finger. The notch widens and takes the accent colour while held, and the backdrop fades as it goes down. |
| Let go | Goes to the snap point nearest to where the drag was heading, not just where the finger stopped. |
| Flick | A clear flick always moves at least one snap point that way. A hard flick down closes it. |
| Drag it past 30% of the way down from the lowest point | Closes (`closeThreshold`). |
| Pull it above its highest point | Gives a little, then springs back (rubber band). |
| Tap the notch (with snap points) | Steps to the next snap point, back to the first after the last. |
| Arrow Up / Down, Home / End on the notch | Moves between snap points, from the keyboard. |
| Escape, tap the backdrop, Close | Closes. |

Drags start only on the notch and the header (`data-drag-handle`), never on a button, link or field, so scrolling
the Body and pressing its buttons work as normal. Add `data-no-drag` to anything else in the header that must not
start a drag. On Android a tiny vibration marks each change of snap point.

## Motion

- Opens with a soft spring (420ms, a small overshoot), so it lands rather than stopping dead.
- Settles between snap points in 320ms on `--sheet-ease`.
- Leaves fast (220ms, speeding up as it goes).
- Under reduced motion it jumps straight to each position.

## Look

- Same surface as a Dialog (`--overlay-*`), with `--sheet-r` top corners, `--sheet-shadow` and no bottom border.
- The notch is `--grab-w` × `--grab-h` in `--grab-bg`, inside a 72×22px target.
- It hangs 48px (`--ui-sheet-under`) below the screen's edge, out of sight, so the spring and the rubber band never
  show a gap under it. The home bar's safe area is padded for.

## Docked panels (not a dialog)

A Drawer is modal: the page behind is dimmed and can't be used until it closes. The labs' phone panels can't work
like that, because the student moves a slider and watches the stage change at the same time. So `SimWorkspace`
keeps its panels docked: the stage stays live above them and shrinks to make room. It still moves like every other
sheet, because it uses the same parts:

- `<Drawer.Notch engine={() => engine} steps />` draws the same notch (tap and arrow keys included).
- `new Drawer.SheetMotion(surface, config)` is the same engine. The `surface` says what a position means on
  screen. A Drawer's sheet slides (a transform). SimWorkspace's panel resizes (`--app-sheet-h`, registered with
  `@property` so it can be animated), so the stage above follows it. It rests at a third, half and 70% of the
  screen.

Anything else that has to stay docked over a live page should do the same: build a `SheetSurface`, and don't
write drag code of its own.

## Props

Everything a Dialog's `Content` takes (except `align`, and `kind`, which is always `drawer`), plus:

| Prop | Default | Meaning |
|---|---|---|
| `snapPoints` | | Heights it can rest at, lowest first. |
| `snap` | `0` | Which snap point it is at (bindable). |
| `closeThreshold` | `0.3` | How far down from the lowest point a drag has to go to close it. |
| `dismissible` | `true` | `false`: it can't be swiped, tapped or Escaped away, only closed by its own buttons. |
