# Drawer

`src/components/ui/drawer/`. A panel that comes up from the bottom of the screen, on every screen size. It has a
notch at the top to drag it by, it can rest at more than one height (snap points), and it can be swiped or flicked
away. Every [Dialog](dialog.md) becomes this same sheet on a phone. Both run on one engine (`dialog/sheet.ts`), so
every sheet on the site feels the same.

## When to use it

- A short list of actions or choices on a phone, where a thumb is near the bottom: a lab's Tools menu, its mode
  picker.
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

**Every sheet rests half-way or nearly the whole screen** (`SHEET_SNAPS`: 50% and 94%). **On a phone it opens all
the way up**, so everything in it is in reach of the thumb straight away; on a tablet or wider it opens half-way
(owner, 2026-12-23; `openingSnap()` in `sheet.ts`). Either way it drags between the two and down to close. The
content never decides the height: a sheet holding one line can be pulled down or up just the same, and a long one
scrolls inside whatever is showing. This is the house rule; don't change it for one feature. The lab panels that
stay docked under the stage (`Drawer.Persistent`, below) are not modal and keep opening half-way, so the stage stays
in view.

- A snap point is a height the sheet can rest at: a share of the screen (`0.5`) or pixels (`'320px'`), lowest
  first. Heights come from the layout viewport, so a phone keyboard opening doesn't shrink the sheet.
- It opens at `openingSnap()`: the top on a phone, half-way elsewhere. Bind `snap` to follow it.
- The New Design phone lab **Modes** picker is a bounded exception: `fitInitialSnap` measures the actual
  rendered options and uses that natural height as its lower stop, with the full stop still available.
  If the content is too tall to fit, the existing stops stay in place and it opens fully with scroll.
- On a New Design phone, actual drawers use the same 360ms non-overshooting enter and exit as the persistent
  lab dock. Modal Drawers share the `calm-dim` tint, synchronized with the sheet, instead of veiling the page
  behind them, and every drawer retains its snap policy. New Design phone **Quick Tools** is an anchored
  popover (not a drawer), so it does not use this motion or dimmer.
  The same motion applies to a responsive popover only if it already opens as a bottom drawer (such as Settings);
  it synchronizes its existing popover scrim. Dialogs that actually become ordinary sheets on a phone
  also share the Contribution form timing and synchronized scrim. This includes Home Search and Formula & Data
  Booklet, without changing their dialog content or desktop presentation. Kernel is a separate full-height
  chat workspace: it keeps its existing motion and layout, but shares the 44px Home launcher. Anchored
  popovers and desktop surfaces keep their motion.
- All New Design phone labs share one physical **Pull Drawer** shell, rail and reading pane, implemented by
  `PersistentGroup` (the one-pane `Persistent` API is a thin wrapper). It follows the original d-Block reference:
  52px stationary rail, 44px buttons, 8px safe-area gap, a progressive 4px lower lip and 26→24px corners.
  The actual surface's width, height and bottom move together over 360ms, instead of a separately clipped
  layer or a translated/scaled body. Below the compact stop, the width and lip follow the held finger and
  reverse continuously. The reading width and the stage do not move. Existing Carbon/d-Block authored
  compact heights and safe-area-bounded 97% expanded stop remain; other labs retain shared 50/94% stops.
  Do not add another visual variant or duplicate the rail styling.
- The sheet is as tall as the highest snap point. At lower points, the rest of it is below the screen's edge.
- `snapPoints` exists for the rare sheet that needs other heights (the lab workspace below uses its own). Leave it
  out otherwise.

## Typing in a sheet

When a text field inside the sheet gets focus (an input, a textarea, a maths field), the sheet goes all the way up,
so the keyboard doesn't cover what is being typed. When focus leaves the text fields, it goes back to where it was:
half-way if it was half-way, still up if it was up. If the student drags it while
typing, their choice stays. A lab's Pull Drawer isn't modal and sits on top of the keyboard, so it also gets shorter
by the keyboard's height (`refit()` in `sheet.ts`) and scrolls the field into view: its top must never leave the screen. A sheet never focuses a text field by itself when it opens (it focuses the sheet), so
it doesn't jump up before the student taps one.

## Moving it

| You do | It does |
|---|---|
| Drag the notch or the header | Follows your finger. The notch widens and takes the accent colour while held, and the backdrop fades as it goes down. |
| Let go | Goes to the snap point nearest to where the drag was heading, not just where the finger stopped. |
| Flick | A clear flick always moves at least one snap point that way. A hard flick down closes it. |
| Drag a regular sheet below its lowest point | Closes past its threshold (`closeThreshold`); a Pull Drawer uses the shared reference release trajectory. |
| Pull above the highest point | Regular handle drags retain their own bounded resistance; Pull Drawers clamp to their safe stop. An outward content-edge pull is limited to the actual safe slack (up to 8px). |
| Tap the notch (with snap points) | Steps to the next snap point, back to the first after the last. |
| Arrow Up / Down, Home / End on the notch | Moves between snap points, from the keyboard. |
| Tap anywhere outside it, or press Escape | Closes. |

Header/notch drags start at `data-drag-handle`, not on an embedded control. New Design phone sheets
also hand an intentional outward content pull to the same gesture engine **when the scrollport is already
at its edge**: downward at the top, upward at the bottom. Inward pulls and pulls beginning mid-content
keep native scrolling and momentum. A browser-committed scroll is not stolen partway through; the next
outward pull can be handed off. The first cancelable touchmove may arrive after browser gesture slop;
its capture is anchored to 4px instead of jumping the full delayed distance. Subsequent motion follows
the finger, reverses continuously, and settles through the existing snap/dismiss runner. A canceled or
multi-touch capture returns to the current snap without writing a preference. At the full stop the sheet
offers up to 8px of resistance only where actual safe/headroom space exists. Its body does not rubber-band.

Use `Drawer.Body` / `Dialog.Body` for ordinary scroll content. A custom primary scrollport in a sheet
(such as Search results, Settings, the shared Contribution form/review body, or the visible
Paper Explorer step) can be marked `data-sheet-scroll`; do not mark internal unrelated
scrollers. Horizontal strips, nested scrollers, forms, sliders, canvas/math controls and dedicated
drag sources retain their own gestures. Mark a custom source with `data-no-drag`. An ordinary row button
or link still receives an untouched tap, but can transfer a recognized vertical pan at the body edge.
On Android a tiny vibration marks each change of snap point.

## Motion

- New Design phone drawers and opted-in Home surfaces enter/leave in 360ms using `cubic-bezier(.2,.8,.23,1)` without overshoot. The default legacy modal motion still opens with a 420ms spring where not opted in.
- Regular sheets settle between snap points in 320ms on `--sheet-ease`; Pull Drawers retain the same calm 360ms enter, settle and return.
- Legacy modal exit remains 220ms where the New Design phone preset does not apply.
- Under reduced motion it jumps straight to each position.

## No close button

A sheet has no ✕ or Done to see. It closes the way a sheet is expected to: a tap outside it, a drag or flick down,
or Escape. `Dialog.Header`'s Close stays in the page for screen readers (and shows if a keyboard reaches it), so
leave it in. Don't add a Done button to a sheet.

## Look

- Same surface as a Dialog (`--overlay-*`), with `--sheet-r` top corners, `--sheet-shadow` and no bottom border.
- The notch is `--grab-w` × `--grab-h` in `--grab-bg`, inside a 72×22px target.
- In New Design phone sheets, the visual notch stays 40×4px, but the interactive
  row spans the full sheet width and is 36px high. For multi-stop sheets, the whole row is the same semantic
  button; either edge taps or drags, while content below can still scroll. Kernel's full-height panel uses its
  actual existing Close and Escape actions instead of showing a decorative drag affordance.
- The four Home phone actions (Search, Booklet, Settings and Kernel) each use a 44×44px target with a centered
  18px icon and 4px gap, without changing their panel contents or the tablet/desktop header.
- Ordinary phone overlays use the **Contribution form's opaque sheet chrome**: shared
  `--form-sheet-surface` and `--form-sheet-rim`, `--sheet-r` corners, `--sheet-shadow`, and no glass blur.
  The form gutter is 18px; the Booklet uses the reference header inset (4px top, 10px bottom). Search and the
  Booklet retain their dedicated result/content scroll areas; Settings keeps an independent scrolling body.
  Keep each overlay's content structure, safe areas and natural height. This is a surface preset, not a
  common height or a redesign of the Contribution form itself.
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

## Dialogs built in Astro

The contribution form is a plain `<dialog>` written in Astro, with its own TypeScript and no Svelte. On a phone it
still becomes the same sheet: `nativeSheet(dialog, box, onDismiss)` from `ui/dialog/native.ts` puts the engine on
it, sets `data-sheet` on the `<dialog>` for its CSS, opens it where every sheet opens (all the way up on a phone) with focus on the sheet, wires the notch and
raises it while a field has focus. The markup needs the notch that `Notch.svelte` draws:

```html
<div class="ui-grab" data-drag-handle><button type="button" class="ui-notch" aria-label="…"><i></i></button></div>
```

Call `enter()` after `showModal()`, wait for `exit()` before `close()`, and `destroy()` when it closes. A new
overlay should still be a Svelte `<Dialog>`. This is only for forms that are already Astro.

## Not a sheet

The full-screen picture viewer (`lib/ui/cropZoom.ts`) stays as it is. Dragging it pans the picture, so a drag
can't also move a sheet, and a picture needs the whole screen.

## Props

Everything a Dialog's `Content` takes (except `align`, and `kind`, which is always `drawer`), plus:

| Prop | Default | Meaning |
|---|---|---|
| `snapPoints` | | Heights it can rest at, lowest first. |
| `snap` | `0` | Which snap point it is at (bindable). |
| `closeThreshold` | `0.3` | How far down from the lowest point a drag has to go to close it. |
| `dismissible` | `true` | `false`: it can't be swiped, tapped or Escaped away, only closed by its own buttons. |

### Persistent launcher (nonmodal Pull Drawer)

Use `Drawer.Persistent` for one launcher/reading pane whose student must still be able to operate the stage.
It delegates to the same physical `PersistentGroup` component, with the same rail, safe area, grip, body spacing,
motion, focus, and edge handoff. Do not use it for modal focus handling; use `Root` and `Content` for a modal.

```svelte
<Drawer.Persistent title="Controls" launcherIcon="sliders" bind:open bind:snap
  initialSnap={() => readHeight()} onSnap={(value) => saveHeight(value)}>
  <!-- controls -->
</Drawer.Persistent>
```

- `title` labels the region and is the default launcher label. `launcherLabel` (or a static `launcher()`
  snippet) can provide a shorter label. Every rail item keeps its name and icon in both states;
  `aria-expanded` and the accent background identify the active item. Tap the same item to close.
  Do not replace it with Done or put an interactive element inside a launcher.
- Mount only in the phone workspace. Keep the existing inline layout and native dialog paths elsewhere.
  Default shared 50/94% snaps remain; `initialSnap` and `onSnap` use zero-based indices. User snap
  changes are saved, not temporary keyboard expansion.
- The physical rounded surface grows and returns in 360ms with no separate lower overlay. The stable
  rail, icon and reading width never scale. Below compact, the actual width, lip and corners follow
  slow finger motion and reverse with it. Reopening continues from the painted pose. Reduced motion
  settles immediately.
- The surrounding stage stays in normal tab and pointer order. Escape, an outward edge/handle drag,
  and a deliberate outside tap dismiss unless `dismissible={false}`; an explicit active-launcher tap
  still closes. Stage actions are not intercepted. Use the modal Drawer if background interaction
  should be blocked.
- Reserve room below important stage content for the launcher in the calling workspace. The shared
  Pull Drawer body leaves the same 64px rail clearance and reading padding across labs.
- The mobile lab's native Modes picker closes and temporarily hides the Pull Drawer. Its closed
  launcher rises back on dismissal (instantly with reduced motion), without changing saved heights.
  The native modal owns pointer and keyboard focus throughout.

Local smoke test: start the dev server, install Playwright and Chromium in a throwaway workspace, then set
`ARSENAL_URL` to the local server origin and `PLAYWRIGHT_MODULE` to the installed Playwright package before running
`node scripts/test-persistent-drawer.mjs`. If using a system Chromium, set `CHROMIUM_EXECUTABLE` as well.
Use `node scripts/test-persistent-dock-return.mjs "$ARSENAL_URL"` for the real-lab return, reversal, and reduced-motion
checks. Set `DRAWER_RETURN_TRACE_DIR` to retain the frame measurements.
Set `DRAWER_MOTION=normal` to exercise the animated variant as well. The viewport-shrink check is an emulation,
not a replacement for typing on an actual iPhone.

### Persistent group (nonmodal)

Use `Drawer.PersistentGroup` for several launchers/reading panes in the same Pull Drawer.
The one-pane API delegates to this component; there is no second geometry engine. The stage remains in the document's normal focus order and does not resize. Both single and grouped drawers cap their
highest phone stop below the measured sticky lab header only when it would block an actual header control
(such as in short landscape or with a tall safe area). Lower stops remain unchanged if they fit; native modal
stops are unaffected.

The expanded and compact positions and touch behavior can be verified with
`node scripts/test-persistent-header-headroom.mjs "$ARSENAL_URL"`.

```svelte
<Drawer.PersistentGroup {panes} bind:pane bind:open bind:snap
  readSnap={(pane) => readHeight(pane)} onSnap={(pane, index) => saveHeight(pane, index)}>
  {#snippet content(pane)}
    <!-- one mounted pane per id -->
  {/snippet}
</Drawer.PersistentGroup>
```

`panes` is a nonempty list of `{ id, label, icon? }`. Default shared `SHEET_SNAPS` apply;
only the two existing original lab workspace presets supply a custom `compactHeight`. `readSnap`
and `onSnap` use zero-based indices. `onSnap` does not write when switching panes or when the
keyboard raises the sheet. Tapping the active launcher closes; another launcher shows its own
reading position and saved height. The same actual physical surface, rail, corners, gap and lower
lip apply to one or multiple panes; content does not scale, and the reading width stays fixed.
Reserve canvas and bottom scroll clearance in the workspace.

For an inventory drag, call the instance's `suspendForItemDrag()` after
capture begins. On every terminal outcome call `finishItemDrag(placed)`.
A valid placement closes the sheet; an invalid or cancelled gesture restores
the same pane, snap, and scroll. Suspension never removes, reparents, or inerts
the captured content. The workspace still owns pointer capture and drop validation.
`close(false)` allows an independent mode picker to close the group without
taking focus back from its new trigger. Use native Dialog/Drawer for modal UI.

The browser fixture is `scripts/test-persistent-group.mjs` and uses the same
Playwright and local server settings as the single-pane smoke test. For actual compiled phone routes,
`node scripts/test-pull-drawer-motion.mjs "$ARSENAL_URL"` verifies physical frame and reversible
width/lip motion; `node scripts/test-drawer-scroll-edge.mjs "$ARSENAL_URL"` verifies trusted first-edge
pulls in Pull Drawers, Search, Settings and Booklet, with ordinary taps and protected strip/slider
gestures. The Booklet's existing compact landscape header may occupy the visible scrolling region;
its default full body is tested there. Browser device emulation does not replace physical Safari testing.
Run `node scripts/test-native-custom-scrollports.mjs "$ARSENAL_URL"` for every Contribution card,
its review/edit and contextual paper entry, Paper Explorer steps, and desktop pass-through.

### Native tool handoff

For a drawer that opens another overlay, an opt-in `onClosed` callback fires after the browser releases the
native top layer and opener focus is restored. Queue the destination in the caller; don't start a second
overlay while the first drawer is animating away. The New Design phone lab uses anchored Quick Tools for Search, Kernel, the booklet and Settings;
that popover is not itself a bottom sheet. Preserve native destination focus and handoff.

The phone New Beta Modes sheet opts into `syncSheetScrim`: its native backdrop and sheet use the shared
motion timing, and the scrim fades only below the lowest snap point. Other drawers retain
their default behavior.

To smoke-test on the Kinetics route, start the local dev server and run
`ARSENAL_URL=http://localhost:4329 node scripts/test-native-sim-header.mjs`. Install Playwright and Chromium in
a throwaway workspace and set `PLAYWRIGHT_MODULE` to its Playwright package. Set `CHROMIUM_EXECUTABLE` if
using a separate Chromium binary. This supplements, not replaces, validation on a physical phone.
