# Components

How UI pieces are built on this site. In short, it's the shadcn/ui idea without shadcn: **every piece of UI that
shows up in more than one place (a dialog, a sheet, a menu, tabs, a button, a badge) is defined once, as its own
component in `src/components/ui/`, and every page and feature builds with those pieces.** Nobody hand-builds another
modal or segmented control inside a feature. The code is ours to read and change: there's no package to install.

Why: until December 2026 the site had 18 overlays built about six different ways, 5 backdrop colours, about 20
definitions of "phone" and copies of the same controls in dozens of files. Making it work on phones meant fixing each
copy one by one (issue #136). With one component per piece, a phone fix is made once and reaches every page.

## Three kinds of component

| Folder | What lives there | Examples |
|---|---|---|
| `src/components/ui/<name>/` | **Primitives**: generic pieces with no idea what the site is about. They own behaviour and look. | `dialog`, `drawer`, `popover`, `dropdown-menu`, `tabs`, `toggle-group`, `button`, `badge` |
| `src/components/blocks/<name>/` | **Blocks**: site-specific pieces built only from primitives and used in more than one place. | `unit-picker`, `practice-shell`, `plot` |
| everything else (`papers/`, `kernel/`, `sims/`, `contribute/` …) | **Features**: one screen or tool. They compose blocks and primitives and hold the actual content. | `QuestionBank`, `Kernel`, a lab |

The flat `.svelte` files sitting directly in `src/components/ui/` today (`CommandPalette`, `DataBooklet`,
`PerfPicker` …) are features, not primitives. They move out as #136 rebuilds them on the primitives.

## A primitive's folder

```
src/components/ui/dialog/
  Root.svelte  Trigger.svelte  Content.svelte  Header.svelte  Title.svelte  Description.svelte
  Body.svelte  Footer.svelte  Close.svelte
  dialog.css          all of the primitive's styles, built only from tokens (src/styles/tokens.css)
  context.svelte.ts   the state the parts share (open, ids), scroll locking
  sheet.ts            plain TypeScript behaviour: here, how a bottom sheet drags, snaps and springs
  Dialog.astro        only if Astro pages need it without an island: the same markup and classes
  index.ts            exports the parts
```

Each primitive also has a design page in [design-system/ui/](../design-system/ui/README.md): what it is for, how it
looks and moves, and what not to do with it.

Use it like shadcn-svelte, with a namespace import:

```svelte
<script lang="ts">
  import * as Dialog from '../ui/dialog';
  let open = $state(false);
</script>

<Dialog.Root bind:open>
  <Dialog.Trigger class="btn">Show progress</Dialog.Trigger>
  <Dialog.Content label="Revision progress">
    <Dialog.Header title="Your progress" />
    …
  </Dialog.Content>
</Dialog.Root>
```

For the uncommon case of an existing, mounted surface that must morph into a modal in place, use
`Dialog.Layer` rather than building a scrim or moving focus in the feature. It temporarily gives the same
surface native modal semantics and the shared scroll lock; the feature supplies only its own geometry.
Ordinary dialogs and phone sheets still use `Dialog.Content` / `Drawer.Content`.

A primitive with one part (a `Button`, a `Badge`) exports it by name: `import { Badge } from '../ui/badge'`.

A block's folder is the same, in `src/components/blocks/<name>/`. Its CSS is imported once from the stylesheet of
the pages that use it (`practice-shell.css` from `sim.css`, since only labs have a Practice tab).

## Rules for primitives

1. **The primitive owns the behaviour.** Opening, closing, Escape, focus trapping and its return, scroll locking,
   clicks outside, swipe to close, ARIA roles and the reduced-motion version all live in the primitive. A feature
   never writes `role="dialog"`, a backdrop, an Escape handler or `focusTrap` itself.
2. **The primitive owns its phone form.** A `Dialog` turns itself into a bottom sheet on a phone, and so does a
   `Popover`. Features don't write phone rules for them. "Phone" means `data-surface="phone"`, decided by one rule
   (`src/scripts/surface-rule.js`, which the boot scripts and `surface.ts` share). In code, ask `isPhone()` or
   follow `watchSurface()` from `src/lib/surface.ts`; never test the window's width for it (ui-check fails a
   `matchMedia('(max-width…')`). A CSS width query that only reflows content to fit the space is fine.
3. **Looks come from tokens only:** colours, `--scrim`, the `--z-*` stacking scale and the `--sheet-*` values in
   `tokens.css`. No hex, no `rgba()`, no bare z-index numbers. It has to work in every palette, in light and dark,
   with glass on or off, and in the redesign (`data-ui="flat"`).
4. **Variants are props, not extra classes.** `<Button variant="ghost" size="sm">`, `<Badge tone="bad">`. The
   component sets `data-variant`/`data-size`/`data-tone`, and its CSS file styles those attributes. Every part also
   takes a `class` prop that is added to its own, for layout tweaks (margins, grid placement), never to restyle it.
5. **Svelte 5 runes only:** `$props()`, `$bindable()` for `open` and `value`, snippets for content, and
   `{...rest}` passed on to the root element so `aria-*` and `data-*` attributes reach it.
6. **Astro pages:** a Svelte component's parts can't share state across separate Astro islands, so an Astro page
   either mounts one Svelte feature that uses the parts, or uses the primitive's `.astro` twin plus its `.ts`
   behaviour (for example `data-dialog` attributes wired up once per page). Both emit the same classes, so they
   look the same.
7. **Each primitive's CSS file is imported once**, from `src/styles/ui.css`, which `global.css` and `sim.css` load.
   Features don't import primitive CSS themselves.
8. **Write a short "why" comment at the top of each part**, like the rest of the code, and list the primitive in
   the table below when you add it.

## Rules for features

- If what you need exists in `ui/` or `blocks/`, use it, even if it is 90% right: add the missing prop to the
  primitive rather than copying it.
- If it doesn't exist and you'd use it in a second place, make it a primitive (or block) first, in its own PR.
- Class names a feature may still write: layout of its own content. Not: `.modal-*`, `.sheet*`, `.seg`, `.tabs`,
  `.btn` variants, `.chip` variants. Those belong to their primitive.

`scripts/ui-check.mjs` (run by `pnpm run build`) counts hand-built overlays, menus, tab rows, segmented controls and
bare z-index numbers outside `src/components/ui/<name>/`. It holds a baseline of the copies that exist today
(`scripts/ui-check-baseline.json`). The build fails if a file gets more of them, or a new file starts one. When you
move a copy onto a primitive, run `node scripts/ui-check.mjs --update` to lower the baseline in the same PR.

## The component list

Primitives are named after [shadcn/ui's list](https://ui.shadcn.com/docs/components) (the same names as
shadcn-svelte), so anyone who knows it can find their way around, and its split between kinds of overlay holds:
a **Dialog** sits in the middle of the screen, a **Drawer** slides up from the bottom and can be swiped down, a
**Sheet** is a panel that slides over the page from the side, and a **Sidebar** is docked beside the page and pushes it aside. On a phone a Dialog and a Popover turn into a Drawer by themselves.

Status: **planned** → **built** → **adopted** (every copy moved over). Counts are from the December 2026 audit (#136).

### Tier 1: overlays (the cross-device problem that started #136)

| Primitive | Status | Replaces |
|---|---|---|
| `dialog` | built: KeyboardHelp, ProgressModal, FunctionsGuide, the search palette (CommandPalette), the booklet as a pop-up (DataBooklet; docked it waits for `sidebar`); ContributionDialog stays an Astro `<dialog>` but is the same sheet on a phone (`dialog/native.ts`) ([page](../design-system/ui/dialog.md)) | none. cropZoom's full-screen picture viewer is left on purpose: dragging it pans the picture |
| `alert-dialog` | built: `ask()` for loading a saved copy over your answers (SolveBar), a big question-bank PDF. The other four `confirm()`s became Undo toasts. The build fails on a new `confirm()` or `alert()` ([page](../design-system/ui/alert-dialog.md)) | none |
| `drawer` | built: SimHeader's Modes and Tools sheets, Carbon's Classic phone drawer and New Design phone real-morph material rail (`sims/carbon/PhoneDrawer.svelte`), and the engine and notch behind `SimWorkspace`'s docked lab panels and every Popover on a phone ([page](../design-system/ui/drawer.md)) | none |
| `sheet` | built (`ui/sheet/`, a Dialog from the side; a bottom sheet on a phone); nothing uses it yet ([page](../design-system/ui/sheet.md)) | nothing hand-built yet. It's here so a side panel over the page is never built inside a feature again |
| `sidebar` | built (`ui/sidebar/`: `roomFor`, `dock`, `lineUp`, `resizer`, `<Sidebar.Resize>`); the question list (`explorerDock.ts`) and Kernel and the booklet (`sideWindow.svelte.ts`) run on it, and the boot scripts use the same widths; a new hand-written `role="separator"` fails the build ([page](../design-system/ui/sidebar.md)) | `SideTabs` (the right-hand window's Kernel/Booklet switch: its own slide between the two windows' copies). The two windows still dock at different widths on purpose (1024px left, 1100px right), now in one place |
| `popover` | built: settings (PerfPicker), OwnAI's and AskElsewhere's cards (the plain-HTML one through `openPopover`), PaperExplorer's panel, InkPad's thickness box; a bottom sheet on a phone ([page](../design-system/ui/popover.md)) | none |
| `dropdown-menu` | adopted: Kernel's "How should Kernel help?", InkPad's shapes, eraser and toolbar-position menus; stays a small menu on a phone ([page](../design-system/ui/dropdown-menu.md)) | none |
| `command` | built (`ui/command/`: Root, Input, List, Item, Group, Empty); the control centre's search uses it inside a Dialog; a new hand-written `role="combobox"`/`"listbox"` fails the build ([page](../design-system/ui/command.md)) | none |
| `toast` (shadcn/ui's `sonner`) | built on svelte-sonner, styled only from our tokens: Undo after clearing a paper's answers, clearing the pen pad, removing what was drawn on the question and removing a photo; InkPad's hints; the update notice ([page](../design-system/ui/toast.md)) | none. Carbon Alchemy's note in the flask stays: it explains a reaction where it happened, not a toast |
| `tooltip` | built: takes over every `title` on the site (hover, keyboard focus, long press on touch); features keep writing `title` ([page](../design-system/ui/tooltip.md)) | none |

### Tier 2: the controls copied most

| Primitive | Status | Replaces |
|---|---|---|
| `button`, `button-group` | built (`ui/button/`: `<Button>`, `Button.astro`, `buttonClass()`); adopted everywhere outside the labs, and the build fails on a new hand-written `class="btn"` ([page](../design-system/ui/button.md)) | the labs' 287 `class="btn …"` (they move over when the labs are open again); icon-only toolbar buttons (`kx-icon-btn`, `ip-btn`), `.modal-x` and other close buttons, which become `size="icon"` |
| `toggle` | built (`ui/toggle/`: `<Toggle>`, `toggleClass()`); every filter chip outside the labs uses it, and a new hand-written `class="fchip"` fails the build ([page](../design-system/ui/toggle.md)) | the labs' `.fchip`s; about 20 other hand-made `aria-pressed` buttons that aren't chips (the pen pad's tools, the palette orbs) |
| `toggle-group` | built (`ui/toggle-group/`, looks `seg` and `chips`); settings, Kernel's settings, the theme switch, the booklet, the maths tables, the bank, mock and Insights use it; `Seg.svelte` and `FilterRow.svelte` stay as pass-throughs for the labs, and new `class="seg"`/`"frow"` or imports of them fail the build ([page](../design-system/ui/toggle-group.md)) | the labs' `<Seg>`/`<FilterRow>`; `SideTabs` (own slide logic); `TypeFilter.astro`'s chip row (an Astro carousel) |
| `tabs` | built (`ui/tabs/`: Root, List, Trigger, Content; arrow keys, roving Tab stop); both Insights pages use it; `SubTabs.svelte` stays as a pass-through for the labs ([page](../design-system/ui/tabs.md)) | the labs' `<SubTabs>`; `SimHeader`/`SimWorkspace` tablists (labs chrome); `ktab`, `ctab`, `app-tab`, `gl-side-tabs` |
| `slider` + `field`, `label` | planned | the lab control row (`label.ctl` > `.ctl-l` + `input.slider`), about 190 copies in 61 files |
| `native-select` | built (`ui/native-select/`: `<NativeSelect>`, `NativeSelect.astro`); every select outside the labs uses it: the contribution form, Kernel's settings, About me, the quiz and tutor set-up, the bank, the practice shell ([page](../design-system/ui/input.md)) | the labs' `.sel` and `.inp` selects |
| `input`, `textarea`, `input-group` | input and textarea built (`ui/input/`, `ui/textarea/`, `fieldClass()`), one look shared with native-select; the contribution form, Kernel's settings and chat list, the bank, the booklet's tables, the answer box and the copy boxes use them; a new bare `<input>`/`<textarea>`/`<select>` fails the build ([page](../design-system/ui/input.md)). input-group built (`ui/input-group/`: Root, Addon, Input, Button, and `SearchField`, the site's search box): every search box outside the labs (home, topics, resources, Insights, the bank, the booklet) and the mock's mark stepper; a new hand-built `.search` or `SearchInput` fails the build ([page](../design-system/ui/input-group.md)) | Kernel's message box and edit box (a composer block later); the labs' `SearchInput` |
| `badge` | built (`ui/badge/`: `<Badge>`, `Badge.astro`, `badgeClass()`); every badge outside the labs uses it: topic chips, unit and kind labels, the "asked before" stars, Ctrl+K's tags, the bank's counts and hits, the answer box's mark, the resources' times and units, the layout prompt's Beta; a new hand-written `class="chip"` fails the build ([page](../design-system/ui/badge.md)) | the labs' `.chip` buttons, `.badge` and `ac-badge`; `label-chip` is a heading, not a badge |
| `card` | built (`ui/card/`: `<Card>`, `Card.astro`, `cardClass()`): surface (`.panel`, every page card outside the labs takes its class from `cardClass()`, about 90) and inset (Kernel's settings groups, the resources, the contribution choices, the layout prompt); a new hand-written `panel`/`glass` fails the build ([page](../design-system/ui/card.md)) | the labs' `.panel`, `mc-card`, `st-card`; the hub's tool card (`.card`) is a surface card with its own layout; `.qcard` is `question-card` (built) |
| `table`, `data-table` | built (`ui/table/`: `.ui-table` and `SortHead`); adopted by both Insights pages and the question bank's query reference | the lab result tables (`.rtab`) repeated across lab CSS files move over when the labs are open for changes again |

### Tier 3: smaller but still copied

| Primitive | Status | Replaces |
|---|---|---|
| `checkbox`, `radio-group`, `switch` | built (`ui/checkbox/`, `ui/radio-group/`, `ui/switch/`): the bank's, Insights' and the tutor set-up's ticks and the contribution form's promises; the MCQ answer picker; the settings switches and Ctrl+K's tracks. A new hand-written checkbox, radio or `role="switch"` fails the build ([checkbox](../design-system/ui/checkbox.md), [radio group](../design-system/ui/radio-group.md), [switch](../design-system/ui/switch.md)) | the contribution form's kind picker (hidden native radios read by its script); the labs |
| `accordion`, `collapsible` | built and adopted (`ui/collapsible/`: `<Collapsible>`, `collapsibleClass()`; an accordion is Collapsibles sharing a `name`): every `<details>` outside the mark scheme and the labs ([page](../design-system/ui/collapsible.md)) | 21 hand-styled `<details>` in 13 files |
| `carousel`, `scroll-area` | `carousel` built (`ui/carousel/`: `Carousel.svelte`, `Carousel.astro`, on `jumpCarousel.ts`); the unit pills, the type filter, the maths symbols and the booklet tabs use it, and a hand-written `car-track`/`car-arrow` fails the build ([page](../design-system/ui/carousel.md)). `scroll-area` not needed: lists scroll natively (sideways rows are carousels) | sideways pill rows with arrows |
| `resizable` | built: the sidebar's handle, also exported as `ui/resizable` `Handle` ([page](../design-system/ui/resizable.md)) | three drag handles: the booklet, the question list, Kernel |
| `progress` | built and adopted (`ui/progress/`): Kernel's allowance, both Insights pages ([page](../design-system/ui/progress.md)) | mastery and progress bars |
| `kbd` | built and adopted (`ui/kbd/`): every `<kbd>` outside the labs ([page](../design-system/ui/kbd.md)) | 43 `<kbd>`s |
| `alert`, `empty` | built and adopted (`ui/alert/`, `ui/empty/`): the question notes, the inline errors, every "nothing here yet" card and line ([alert](../design-system/ui/alert.md), [empty](../design-system/ui/empty.md)) | notes, warnings and "nothing here yet" states |
| `item` | built (`ui/item/`): the spec-point rows on the topics and resources pages ([page](../design-system/ui/item.md)). Search results are `ui/command` items; resource cards keep their own markup | list rows |
| `hover-card` | built: the repeat chips on a paper page preview the other question ([page](../design-system/ui/hover-card.md)) | nothing hand-built; new previews of a link use it |
| `skeleton`, `spinner` | adopted: the answer box and equation editor while they load (skeleton); Kernel's mic, the Mark and Check buttons, the Graph Lab's engine (spinner) ([skeleton](../design-system/ui/skeleton.md), [spinner](../design-system/ui/spinner.md)) | loading states: four hand-drawn spinners and the "Loading…" text |
| `separator`, `breadcrumb`, `pagination`, `combobox` | `separator` and `pagination` built (pagination adopted by the bank, the question pager and mocks: [separator](../design-system/ui/separator.md), [pagination](../design-system/ui/pagination.md)); `breadcrumb` and `combobox` planned `combobox` is `ui/command` (the search palette and the control centre). `breadcrumb` is not needed: every page has one back pill to the page above it (page-header) | small one-offs (`combobox` for the contribution form's paper picker) |
| `chart` | planned | lab plots and Insights bars (shared axes, gridlines, labels) |
| `icon` | built (`ui/icon/`: `Icon.svelte`, `Icon.astro`, `icons.ts`); the icons used in more than one place (sparkle, chevrons, plus, tick, copy, search) are drawn from it, and drawing one inline again fails the build ([page](../design-system/ui/icon.md)). One-off drawings stay inline | inline SVG copied into many files |
| `copy-button` | built and adopted (`ui/copy-button/`: `<CopyButton>`, `copyText()`; the old `ui/CopyButton.svelte` passes through for the labs) ([page](../design-system/ui/copy-button.md)) | copy buttons built by hand |
| `typography` | planned (styles in `base.css` today) | headings, eyebrows (`.eyebrow`), long-form pages (`.prose-page`): one set of text styles, so a feature never sets its own heading sizes |

**Kernel's chat** (`message`, `bubble`, `message-scroller`, `attachment`, `questionnaire` in shadcn's list):
built as primitives only if a second place needs them. Today only Kernel does. `trace` is built
(`ui/trace/`, "What Kernel did" above an answer), so any later AI feature shows its steps the same way.

**Not needed:** `select` (we use `native-select`), `aspect-ratio`, `avatar`, `calendar`, `date-picker`, `range-calendar`, `input-otp`, `context-menu` (left out on purpose: hidden, no phone equivalent, hides the browser's menu; use a ⋯ `dropdown-menu`),
`menubar`, `navigation-menu`, `direction`, `code-block`, `marker`. Add one when a real use turns up.

### Blocks

Blocks are the site's own repeated pieces. They aren't in shadcn's list, but the rule is the same: one component,
used everywhere. Counts are files and uses in `src/` (December 2026).

**Labs** (every lab builds these by hand today):

| Block | Status | Replaces |
|---|---|---|
| `lab-shell` | planned | the lab tab layout: `main.layout` > `section.panel.stage` (`.stage-head`, `.label-chip`, `.stage-tools`) + `aside.panel.side`, in about 150 files. Its phone form is the job `SimWorkspace` does today |
| `panel` | planned | `.panel` plus its heading `.ph` (about 400 and 235 uses), the surface every lab and many pages use |
| `lab-control` | planned | `label.ctl` > `.ctl-l` + `input.slider` (+ `.row2`, `.ctls`, presets), about 690 uses in 67 files |
| `readout` | planned | `.reads`, `.facts`, `.hud` number readouts, about 325 uses in 60 files |
| `lab-board` | planned | the same board renamed per lab: `mc-board`/`st-board`/`dec-board`, `mc-two`/`st-two`/`dec-two`, `mc-presets`/`st-presets`, `mc-key`/`st-key`/`dec-key`, `mc-card`/`st-card` (24 files) |
| `verdict` | planned | `.verdict`, `mc-verdict`, `st-verdict` with `ok`/`warn`/`bad` (32 files), built on `badge` tones |
| `playbar` | planned | `.playbar` + `.playbtn` + `.scrub` + the clock (41 files) |
| `chart` (primitive above) | planned | plot axes, ticks, curves, legends and `.plotbox` (about 300 uses in 65 files) |
| `learn-panel` | planned | the `.why` / `.explain` / `.reveal` / `.note` boxes (about 240 uses in 79 files) |
| `practice-shell` | adopted: all 11 labs' Practice tabs; each lab keeps only its question generator and figure ([page](../design-system/ui/practice-shell.md)) | the 11 `sims/*/Practice.svelte` copies (`.qpanel`, `.titem`, `.topicsel`, `.opts`, `.qprompt`, score) |
| `equation` | planned | `.eq` equations (about 280 uses in 71 files), with the chemistry and maths formatting in one place |

**Past papers and pages:**

| Block | Status | Replaces |
|---|---|---|
| `question-card` | built and adopted (`blocks/question-card/`: Root, Head, Crops, Part, Topics, MarkScheme, Sizer, in Svelte and Astro): the paper page, both topic pages, the bank and the mock's three copies; carries the question-size buttons to topics, the bank and mocks; a new hand-written `qhead`, `ms-part` or `<img class="crop">` fails the build ([page](../design-system/ui/question-card.md)) | `.qcard`, `.qhead`, marks, mark-scheme parts (`.ms-*`) and crops, written separately for papers, topics, mocks and the bank |
| `question-list` | built (`blocks/question-list/`: Root, Head, Row; `Root.astro`); paper, topic, bank and mock lists use it ([page](../design-system/ui/question-list.md)) | the question list window (`.pq-ex`, `.qt-row`); docked, it's a `sidebar` |
| `unit-picker` | built (`blocks/unit-picker/`); all 7 unit rails use it ([page](../design-system/ui/unit-picker.md)) | the `.unit-rail` / `.u-pill` row (code, name, count) |
| `page-header` | built (`blocks/page-header/PageHeader.astro`, and `PageHeader.svelte` for the labs on the redesign's shell); every redesign page head uses it ([page](../design-system/ui/page-header.md)). `typography` (eyebrows, ledes elsewhere) is still planned | `.pp-head`, `.pp-back`, `.lede` |
| `section` | built as `section-header` (`blocks/section-header/`, Astro and Svelte); Classic's `.section-h` and the redesign's `.sec-h` are one markup now ([page](../design-system/ui/section-header.md)). `.sec` stays a class | `.sec` with `.sec-h` / `.section-h` headings |
| `credit-note` | built (`blocks/credit-note/`: `CreditNote.astro`, `Sources.astro`, `PAPER_SOURCES`); every credit on Classic and the redesign uses it, and one written by hand fails the build ([page](../design-system/ui/credit-note.md)). `.paper-note` is the Alert primitive | `.credit-note`, `.pp-credit`, `.pq-credit` |
| `empty-state` | built: it is `ui/empty`'s card form, used by every "nothing here yet" view | `.empty-state` / `.empty` (37 files), built on the `empty` primitive |
| `ask-pair` | built (`blocks/ask-pair/`: `AskPair.astro`, `AskPair.svelte`); paper, topic and answer rows use it ([page](../design-system/ui/ask-pair.md)). The labs' two copies wait while the labs are on hold | the "Ask Kernel" + "Ask elsewhere" button pair (`.kx-ask-pair`) |
| `tool-card` | exists (`ToolCard.svelte`) | tool tiles on hub pages |

**Site chrome** (features, one each, built from primitives): the top bar and subject tabs (`Shell.astro`), the phone tab bar (`.app-tabbar`), the lab header (`SimHeader`), the status line (`StatusLine`), the
contribution banner, the control centre (`CommandPalette`), settings (`PerfPicker`), the formula booklet
(`DataBooklet`) and Kernel.
