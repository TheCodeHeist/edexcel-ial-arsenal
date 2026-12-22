# The UI set: how each component looks, moves and behaves

This folder is the design reference for the components in `src/components/ui/<name>/`, one page per component.
[docs/components.md](../../docs/components.md) says how the code is organised (primitives, blocks, features) and
which components exist or are still planned. These pages say what each one should look like and do, so a developer or
an agent building a screen can pick the right one and use it the way the rest of the site does.

The brand book, [DESIGN.md](../DESIGN.md), still comes first. Everything here is built from its tokens.

| Component | Use it for | Page |
|---|---|---|
| Button | Any action a student presses, or a main link on from a page. Three looks, three sizes. | [button.md](button.md) |
| Toggle | One chip that is on or off: a filter that works on its own. | [toggle.md](toggle.md) |
| Toggle Group | Pick one of a few: the segmented control, or a labelled row of chips. | [toggle-group.md](toggle-group.md) |
| Tabs | Views of one thing, one shown at a time, with arrow keys. | [tabs.md](tabs.md) |
| Sidebar | A window docked beside the page (the question list; Kernel or the booklet): room rule, docking, resizing. | [sidebar.md](sidebar.md) |
| Command | A box to type in over a list of rows, worked from the keyboard (the Ctrl+K search). | [command.md](command.md) |
| Input, Textarea, Native Select | The fields: one line, several lines, a list to pick from. One look for all three. | [input.md](input.md) |
| Input Group | A field with an icon, text or buttons inside it: the search box (`SearchField`), the mock's mark stepper. | [input-group.md](input-group.md) |
| Checkbox | One thing on or off, applied later (a filter, a form's promise). | [checkbox.md](checkbox.md) |
| Switch | A setting on or off that applies straight away. | [switch.md](switch.md) |
| Radio Group | Pick one answer or value (the MCQ letters), with arrow and letter keys. | [radio-group.md](radio-group.md) |
| Badge | A small label that says what something is: a topic, a unit, a kind, a mark, a count. Never something to press. | [badge.md](badge.md) |
| Card | A box that holds one thing. The page's surface card, or an inset card inside a panel, dialog or popover. | [card.md](card.md) |
| Dialog | A window in the middle of the screen that the student has to deal with before going back to the page. A bottom sheet on a phone. | [dialog.md](dialog.md) |
| Drawer | A panel that comes up from the bottom on every screen size, with a notch to drag, snap points and swipe to close. | [drawer.md](drawer.md) |
| Popover | A small window beside the button that opened it, closed by clicking away. A bottom sheet on a phone. | [popover.md](popover.md) |
| Dropdown Menu | A short list of actions or choices from a button, closed once one is picked. | [dropdown-menu.md](dropdown-menu.md) |
| Alert Dialog | One question before something that can't be undone. Replaces `confirm()`. | [alert-dialog.md](alert-dialog.md) |
| Toast | A short note that something happened, with Undo when it can be taken back. | [toast.md](toast.md) |
| Table | Rows of facts with the same columns; `SortHead` for a column that sorts. | [table.md](table.md) |
| Trace | The steps an AI took while answering, above its answer. | [trace.md](trace.md) |
| Hover Card | A preview of what a link points to, for mouse and keyboard (the repeat chips on a paper). | [hover-card.md](hover-card.md) |
| Skeleton | A placeholder in the shape of what's loading, so the page doesn't jump. | [skeleton.md](skeleton.md) |
| Spinner | Working on it, for an unknown time: in a button, or on a panel that's loading. | [spinner.md](spinner.md) |
| Kbd | A key on the keyboard, as a keycap. | [kbd.md](kbd.md) |
| Progress | A thin bar showing a share: Kernel's allowance, how often a topic comes up. | [progress.md](progress.md) |
| Copy Button | Copies text and says so; `copyText()` for code with its own button. | [copy-button.md](copy-button.md) |
| Collapsible | A header that opens what's under it (plain or boxed); several with one `name` are an accordion. | [collapsible.md](collapsible.md) |
| Empty | "Nothing here yet": a quiet card, or one line in a list. | [empty.md](empty.md) |
| Alert | A note, warning or error in the page: a tinted box with an icon, or one tinted line. | [alert.md](alert.md) |
| Pagination | Numbered result pages, and the Previous / Next steps under one question. | [pagination.md](pagination.md) |
| Separator | A hairline between groups. | [separator.md](separator.md) |
| Sheet | A dialog from the side of a wide screen; a bottom sheet on a phone. | [sheet.md](sheet.md) |
| Resizable | The drag handle of a docked side window (the sidebar's). | [resizable.md](resizable.md) |
| Tooltip | The name of a control or a short hint, from its `title`, on hover, focus and long press. | [tooltip.md](tooltip.md) |
| Carousel | A sideways row of pills or tabs wider than its space: arrows at the ends, never a scrollbar. | [carousel.md](carousel.md) |
| Icon | The shared line icons (sparkle, chevrons, plus, tick, copy, search), drawn in the text colour. | [icon.md](icon.md) |
| Item | One row of a list: a code, its text, a count, all a link. | [item.md](item.md) |
| Question card (block) | One exam question as printed: header, crops, parts, topics, mark scheme, size buttons. Papers, topics, the bank, mocks. | [question-card.md](question-card.md) |
| Practice shell (block) | The Practice tab of a lab: topics, a generated question, the working, the score. | [practice-shell.md](practice-shell.md) |
| Credit note (block) | Where a page's papers came from, naming and linking PaperLords and Physics & Maths Tutor. | [credit-note.md](credit-note.md) |
| Ask pair (block) | "Ask Kernel" and the copy-for-your-own-AI button beside it. | [ask-pair.md](ask-pair.md) |
| Page header (block) | The top of a redesign page: back pill or eyebrow, title, lede, buttons. | [page-header.md](page-header.md) |
| Section header (block) | A section's heading, its line, and buttons on the right. | [section-header.md](section-header.md) |
| Unit picker (block) | The row of unit pills at the top of the papers, topics, resources, insights, bank and mock views. | [unit-picker.md](unit-picker.md) |
| Question list (block) | The window of questions beside a paper, topic, search or mock, and its rows. | [question-list.md](question-list.md) |

More pages are added here as each primitive is built (issue #136).

> `design-system/components/` is the older export from before the site moved to Astro. It describes the look of
> the first playground, not these components. Don't copy markup from it.

## Foundations every component follows

**Colour and surface.** Colours come only from the CSS variables in `src/styles/tokens.css`. Overlays use the
`--overlay-*` surface tokens (`--overlay-bg`, `--overlay-blur`, `--overlay-border`, `--overlay-border-w`,
`--overlay-shadow`). Those tokens already change for the redesign (`data-ui="flat"`), flat labs, glass off, the
high-contrast palette, `prefers-contrast` and forced colours. A component that uses them works in all of those
without its own rules.

**Backdrop and stacking.** The dimmed page behind an overlay is `--scrim`. Dialogs, Drawers and Popovers sit in the
browser's top layer (native `<dialog>` with `showModal()`, or the popover API), so they need no z-index at all. Anything that is not in the top
layer takes its place from the `--z-*` scale, never a bare number.

**Phone.** "Phone" means `data-surface="phone"` on `<html>`, set by `src/lib/surface.ts`. A component that changes
form on a phone does it itself, from that attribute. Features never write phone rules for a component.

**Motion.** Things that arrive ease in with a little life (a small spring or overshoot). Things that leave go
quickly and without fuss. Nothing that moves for longer than about 420ms. Under reduced motion
(`data-motion="reduced"` or the system setting), it still works but nothing animates.

**Words.** Titles say what the window is, in plain words ("Revision Progress", "Keyboard shortcuts"). Close
buttons that sit next to several others get a label that says what they close.

**Accessibility.** Every overlay has a name (its title, or a `label`), traps focus while open, closes with Escape,
and gives focus back to whatever opened it. Touch targets are at least 40px on a phone.
