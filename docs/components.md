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
  Root.svelte  Trigger.svelte  Content.svelte  Header.svelte  Title.svelte  Description.svelte  Footer.svelte  Close.svelte
  dialog.css        all of the primitive's styles, built only from tokens (src/styles/tokens.css)
  dialog.ts         plain TypeScript behaviour, shared by the Svelte parts and by plain-HTML pages
  Dialog.astro      only if Astro pages need it without an island: the same markup and classes
  index.ts          exports the parts
```

Use it like shadcn-svelte, with a namespace import:

```svelte
<script lang="ts">
  import * as Dialog from '../ui/dialog';
  let open = $state(false);
</script>

<Dialog.Root bind:open>
  <Dialog.Trigger class="btn">Show progress</Dialog.Trigger>
  <Dialog.Content label="Revision progress">
    <Dialog.Header><Dialog.Title>Your progress</Dialog.Title><Dialog.Close /></Dialog.Header>
    …
  </Dialog.Content>
</Dialog.Root>
```

A primitive with one part (a `Button`, a `Badge`) exports it by name: `import { Badge } from '../ui/badge'`.

## Rules for primitives

1. **The primitive owns the behaviour.** Opening, closing, Escape, focus trapping and its return, scroll locking,
   clicks outside, swipe to close, ARIA roles and the reduced-motion version all live in the primitive. A feature
   never writes `role="dialog"`, a backdrop, an Escape handler or `focusTrap` itself.
2. **The primitive owns its phone form.** A `Dialog` turns itself into a bottom sheet on a phone, and so does a
   `Popover`. Features don't write phone rules for them. "Phone" means `data-surface="phone"` from `surface.ts`,
   never a width of their own (#136 step 1b).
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
| `dialog` | planned | `.modal-bg`/`.modal-box` in CommandPalette, ProgressModal, KeyboardHelp, LayoutPrompt, FunctionsGuide, DataBooklet; ContributionDialog's and cropZoom's own `<dialog>` |
| `alert-dialog` | planned | 7 `confirm()` calls (the browser's own box, which can't be styled) |
| `drawer` | planned | SimHeader's two `.app-sheet`s, `BottomDrawer` (Carbon lab), PerfPicker's phone sheet, the phone form of every Dialog and Popover |
| `sheet` | planned | nothing hand-built yet. It's here so a side panel over the page is never built inside a feature again |
| `sidebar` | planned | the docked windows beside the page: the booklet, Kernel docked and the question list. Today two separate systems run them (`sideWindow.svelte.ts` and `explorerDock.ts`) and switch on at different widths (1100px and 1024px) |
| `popover` | planned | `.perf-pop`, OwnAI's and AskElsewhere's cards, PaperExplorer's `.px-panel`, InkPad's pen-size box |
| `dropdown-menu` | planned | Kernel's `.kx-menu`, InkPad's `.ip-menu` |
| `command` | planned | the search list inside CommandPalette (which becomes Command inside a Dialog) |
| `sonner` (shadcn/ui calls it `toast`) | planned | InkPad's and Carbon Alchemy's own toasts, the update notice `.upd` |
| `tooltip` | planned | 275 `title=` tooltips, which never show on a touch screen |

### Tier 2: the controls copied most

| Primitive | Status | Replaces |
|---|---|---|
| `button`, `button-group` | planned (`.btn` class today) | about 500 `.btn` uses with variants written in any order (`btn primary big`, `btn big primary`), `.modal-x` and the other close buttons, toolbars |
| `toggle` | planned | 212 hand-made `aria-pressed` buttons in 77 files |
| `toggle-group` | planned (`Seg.svelte`, `FilterRow.svelte` today) | hand-built `.seg` in PerfPicker, KernelSettings, ThemePicker, MathsTables; `.fchip` rows |
| `tabs` | planned (`SubTabs`, `SideTabs` today) | `db-tabs`, `if-tabs`, `gl-side-tabs`, `ktab`, `ctab`, `app-tab` |
| `slider` + `field`, `label` | planned | the lab control row (`label.ctl` > `.ctl-l` + `input.slider`), about 190 copies in 61 files |
| `native-select` | planned | 56 `<select>`s in 27 files. This is our only select: a styled `<select>` opens the phone's own picker, which a custom `select` list can't beat on a phone |
| `input`, `textarea`, `input-group` | planned (`SearchInput.svelte` today) | the contribution form's fields, Kernel's box, search boxes |
| `badge` | planned | `mc-pill`, `st-pill`, `label-chip` and other status pills |
| `card` | planned | `.card` plus 11 renamed copies (`res-card`, `mc-card`, `st-card`, `lt-card` …) |
| `table`, `data-table` | planned | 55 tables in 33 files, including the lab result tables (`.rtab`) repeated across lab CSS files |

### Tier 3: smaller but still copied

| Primitive | Status | Replaces |
|---|---|---|
| `checkbox`, `radio-group`, `switch` | planned | 28 checkboxes, the MCQ answer picker, the settings switches |
| `accordion`, `collapsible` | planned | 21 hand-styled `<details>` in 13 files |
| `carousel`, `scroll-area` | planned (`jumpCarousel.ts` today) | sideways pill rows with arrows |
| `resizable` | planned | three drag handles: the booklet, the question list, Kernel |
| `progress` | planned | mastery and progress bars |
| `kbd` | planned | 43 `<kbd>`s |
| `alert`, `empty` | planned | notes, warnings and "nothing here yet" states |
| `item` | planned | list rows (search results, practice topics, resource rows) |
| `skeleton`, `spinner` | planned | loading states |
| `separator`, `breadcrumb`, `pagination`, `combobox` | planned | small one-offs (`combobox` for the contribution form's paper picker) |
| `chart` | planned | lab plots and Insights bars (shared axes, gridlines, labels) |
| `icon` | planned (not in shadcn, which uses an icon package) | inline SVG copied into 112 files |
| `copy-button` | planned (`CopyButton.svelte` today; not in shadcn) | copy buttons built by hand |
| `typography` | planned (styles in `base.css` today) | headings, eyebrows (`.eyebrow`), long-form pages (`.prose-page`): one set of text styles, so a feature never sets its own heading sizes |

**Kernel's chat** (`message`, `bubble`, `message-scroller`, `attachment`, `trace`, `questionnaire` in shadcn's list):
built as primitives only if a second place needs them. Today only Kernel does.

**Not needed:** `select` (we use `native-select`), `aspect-ratio`, `avatar`, `calendar`, `date-picker`, `range-calendar`, `input-otp`, `context-menu`,
`menubar`, `navigation-menu`, `hover-card`, `direction`, `code-block`, `marker`. Add one when a real use turns up.

### Blocks

| Block | Status | Replaces |
|---|---|---|
| `unit-picker` | planned | the `.u-pill` row in 7 components |
| `practice-shell` | planned | the 11 `sims/*/Practice.svelte` copies |
| `lab-control` | planned | a lab's labelled slider row, built from `field` + `slider` |
