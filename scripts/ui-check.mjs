/* Keeps UI pieces in their own components (docs/components.md, issue #136). Run by `pnpm run build`.

   Counts the things only a primitive in src/components/ui/<name>/ should write: hand-built dialogs, popovers, menus,
   tab rows, segmented controls and filter chips (or the old Seg, FilterRow and SubTabs), resize handles, search boxes over lists, text fields and selects, the browser's confirm() and alert(), svelte-sonner imported directly, a button's classes written by hand, its own focus trapping, the unit-picker pill
   row, and bare z-index numbers. It also counts code that asks the window's width whether this is a phone: src/scripts/surface-rule.js decides that. The
   copies that exist today are listed in scripts/ui-check-baseline.json. The check fails when a file has more of any
   kind than its baseline, so no new copies appear while #136 moves the old ones onto primitives.

   node scripts/ui-check.mjs            check against the baseline
   node scripts/ui-check.mjs --update   write the current counts as the new baseline (after moving copies over) */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const BASELINE = path.join(ROOT, 'scripts', 'ui-check-baseline.json');

// What each kind looks like in source. Kept narrow on purpose: a false alarm here would block a deploy.
const KINDS = {
  dialog: { re: /role=["'{]?\s*["']?dialog\b|<dialog\b|\.showModal\(|createElement\(\s*['"]dialog['"]/g, use: 'ui/dialog, ui/drawer or ui/sheet' },
  popover: { re: /\bpopover=["'{]/g, use: 'ui/popover' },
  menu: { re: /role=["']menu["']/g, use: 'ui/dropdown-menu' },
  tablist: { re: /role=["']tablist["']/g, use: 'ui/tabs' },
  seg: { re: /class=["'](?:[^"']*\s)?seg(?=[\s"'])/g, use: 'ui/toggle-group' },
  // a chip or a row of chips written by hand: <Toggle> from ui/toggle, <ToggleGroup.Root look="chips">
  chip: { re: /class=["'](?:[^"']*\s)?(?:fchip|frow)(?=[\s"'])/g, use: '<Toggle> from ui/toggle, or ToggleGroup look="chips" (toggleClass() in an .astro page)' },
  // the old wrappers stay for the labs only: everything else uses the primitive
  oldSeg: { re: /from ['"][^'"]*ui\/(?:Seg|FilterRow|SubTabs)\.svelte['"]/g, use: 'ui/toggle-group or ui/tabs (Seg, FilterRow and SubTabs are kept for the labs)' },
  // a resize handle beside a docked window, or a box-over-a-list, written by hand
  resizeHandle: { re: /role=["']separator["']/g, use: '<Sidebar.Resize> from ui/sidebar' },
  combobox: { re: /role=["'](?:combobox|listbox)["']/g, use: 'ui/command' },
  // a text field or a list written by hand: <Input>, <Textarea>, <NativeSelect> (or fieldClass() where a directive needs the element)
  field: { re: /<(?:select|textarea)\b(?![^>]*fieldClass)|<input\b(?![^>]*(?:type=["'](?:checkbox|radio|range|file|hidden|color|submit|button)["']|fieldClass))/g, use: '<Input>, <Textarea> or <NativeSelect> from ui/input, ui/textarea, ui/native-select' },
  // A hand-written badge: `class="chip"` (the labs still write it on their buttons) or one of the old badge classes.
  badge: { re: /class=["'`](?:[^"'`]*\s)?(?:chip|mk-badge|cmd-tag|pa-pill|lp-badge|lp-pill|res-ubadge|if-rtag)(?=[\s"'`])/g, use: '<Badge> from ui/badge, or badgeClass() in plain TS' },
  // A hand-written card surface (`panel`, `glass`); the labs still write them.
  card: { re: /class=["'`](?:[^"'`]*\s)?(?:panel|glass)(?=[\s"'`])/g, use: '<Card> from ui/card, or cardClass() where the element keeps its own scoped styles' },
  // A hand-built search pill, or the old SearchInput (kept for the labs).
  search: { re: /class=["'](?:[^"']*\s)?search(?=[\s"'])|from ['"][^'"]*ui\/SearchInput\.svelte['"]/g, use: '<SearchField> or <InputGroup.Root> from ui/input-group' },
  checkbox: { re: /type=["']checkbox["']/g, use: '<Checkbox> from ui/checkbox' },
  radio: { re: /type=["']radio["']|role=["']radio(?:group)?["']/g, use: 'ui/radio-group (or ui/toggle-group for a view or filter)' },
  switch: { re: /role=["']switch["']|class=["'][^"']*\b(?:sw-track|cmd-sw)\b/g, use: '<Switch> or <SwitchTrack> from ui/switch' },
  focusTrap: { re: /\bfocusTrap\b/g, use: 'the primitive, which traps focus itself' },
  unitPills: { re: /class=["'][^"']*\bu-pill\b/g, use: 'blocks/unit-picker', home: 'src/components/blocks/unit-picker/' },
  zIndex: { re: /z-index\s*:\s*-?\d{2,}/g, use: 'a --z-* token from src/styles/tokens.css' },
  // the browser's own pop-ups: grey, unstyled, no phone form, and they freeze the page
  nativeAsk: { re: /(?<![\w.])(?:window\.)?(?:confirm|alert)\(/g, use: 'ask() from ui/alert-dialog, or do it and offer Undo with ui/toast' },
  // toasts go through ui/toast, which keeps sonner's look ours
  sonner: { re: /from ['"]svelte-sonner['"]/g, use: 'toast() from ui/toast (sonner sits behind it, styled from our tokens)' },
  // a button's look written by hand: <Button> (or buttonClass() where a component can't be used) from ui/button
  btn: { re: /class(?:Name)?\s*=\s*\{?\s*["'`](?:[^"'`]*\s)?btn(?=[\s"'`])/g, use: '<Button> from ui/button, or buttonClass() in plain TS' },
  // "is this a phone?" asked of the window's width: the answer is data-surface (src/scripts/surface-rule.js)
  // a question card written by hand: its header, its mark-scheme rows, or a crop of the printed page
  questionCard: { re: /class=["'](?:[^"']*\s)?(?:qhead|ms-part)(?=[\s"'])|<img class=["']crop["']|class:\s*['"]qcard['"]/g, use: 'blocks/question-card (QuestionCard.Root, .Head, .Crops, .MarkScheme; the .astro files of the same names)', home: 'src/components/blocks/question-card/' },
  // a key written as a bare <kbd>
  kbd: { re: /<kbd\b/g, use: '<Kbd> from ui/kbd' },
  // a <details> with its own header look
  details: { re: /<details\b(?![^>]*(?:collapsibleClass|ui-collapsible))/g, use: '<Collapsible> or collapsibleClass() from ui/collapsible' },
  // an empty state or "nothing found" line written by hand
  empty: { re: /(?:class=["']|class:\s*['"])(?:[^"']*\s)?(?:empty-state|kx-empty|if-empty|db-empty|res-empty)(?=[\s"'])/g, use: '<Empty> or emptyClass() from ui/empty' },
  // the clipboard used directly, without the fallback and the "Copied" state
  clipboard: { re: /navigator\.clipboard\.writeText/g, use: '<CopyButton> or copyText() from ui/copy-button' },
  // a note box built by hand (its "!" icon)
  notice: { re: /<span class=["']bang["']/g, use: '<Alert> or alertClass() from ui/alert' },
  // a pager built by hand
  pager: { re: /class=["'](?:pq-pager|pager|pnum)["']/g, use: '<Pagination> or <PaginationSteps> from ui/pagination' },
  // a sideways pill row with arrows, written by hand
  carousel: { re: /class=["'](?:[^"']*\s)?car-(?:track|arrow)(?=[\s"'])/g, use: '<Carousel> from ui/carousel' },
  // the note saying where a page's papers came from
  creditNote: { re: /class=["'](?:[^"']*\s)?(?:pp-credit|pq-credit|credit-note)(?=[\s"'])|class: ['"]credit-note/g, use: 'blocks/credit-note (CreditNote.astro, with Sources.astro for the paper sites)', home: 'src/components/blocks/credit-note/' },
  // the top of a redesign page, or a section's heading row
  pageHeader: { re: /class=["']pp-head["']/g, use: 'blocks/page-header (PageHeader.astro)', home: 'src/components/blocks/page-header/' },
  sectionHeader: { re: /class=["'](?:section-h|sec-h)["']/g, use: 'blocks/section-header (SectionHeader.astro or .svelte)', home: 'src/components/blocks/section-header/' },
  // "Ask Kernel" and the copy-for-your-own-AI button beside it
  askPair: { re: /class=["']kx-ask-pair["']/g, use: 'blocks/ask-pair (AskPair.astro or AskPair from blocks/ask-pair)', home: 'src/components/blocks/ask-pair/' },
  // the question list's window or one of its rows
  questionList: { re: /class=["'](?:qt-row|pq-ex)[\s"']/g, use: 'blocks/question-list (QuestionList.Root, .Row; Root.astro)', home: 'src/components/blocks/question-list/' },
  // a shared icon drawn inline again (the sparkle, the chevrons, plus, the tick)
  icon: { re: /d=["'](?:M12 3l1\.9 5\.1L19 10l-5\.1 1\.9L12 17l-1\.9-5\.1L5 10l5\.1-1\.9Z|M15 6l-6 6 6 6|M9 6l6 6-6 6|M6 9l6 6 6-6|M12 5v14M5 12h14|M5 12\.5l4\.5 4\.5L19 7\.5)["']/g, use: '<Icon> from ui/icon', home: 'src/components/ui/icon/' },
  // a list row (code, text, count) written by hand
  item: { re: /class=["']tp-row/g, use: '<Item> from ui/item' },
  phoneCheck: { re: /matchMedia\(\s*['"`]\s*\(\s*(?:max|min)-width/g, use: 'isPhone() or watchSurface() from src/lib/surface.ts' },
};

// Primitives live in a folder of their own under ui/. The flat files beside them are features (docs/components.md).
const isPrimitive = (rel) => /^src\/components\/ui\/[^/]+\//.test(rel);
// Where focusTrap is defined, not used.
const SKIP = new Set(['src/lib/a11y.ts']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(svelte|astro|ts|js|mjs|css)$/.test(e.name)) out.push(p);
  }
  return out;
}

const counts = {};
for (const file of walk(SRC)) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  if (isPrimitive(rel) || SKIP.has(rel)) continue;
  const text = fs.readFileSync(file, 'utf8');
  for (const [kind, { re, home }] of Object.entries(KINDS)) {
    if (home && rel.startsWith(home)) continue;
    const n = (text.match(re) || []).length;
    if (n) (counts[rel] ??= {})[kind] = n;
  }
}

const sorted = Object.fromEntries(Object.keys(counts).sort().map((f) => [f, counts[f]]));

if (process.argv.includes('--update')) {
  fs.writeFileSync(BASELINE, JSON.stringify(sorted, null, 1) + '\n');
  const total = Object.values(sorted).reduce((s, k) => s + Object.values(k).reduce((a, b) => a + b, 0), 0);
  console.log(`ui-check: baseline written (${total} copies left in ${Object.keys(sorted).length} files).`);
  process.exit(0);
}

const base = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')) : {};
const grew = [], shrank = [];
for (const [file, kinds] of Object.entries(sorted)) {
  for (const [kind, n] of Object.entries(kinds)) {
    const was = base[file]?.[kind] ?? 0;
    if (n > was) grew.push(`  ${file}: ${n - was} more ${kind} (use ${KINDS[kind].use})`);
  }
}
for (const [file, kinds] of Object.entries(base)) {
  for (const [kind, was] of Object.entries(kinds)) {
    if ((sorted[file]?.[kind] ?? 0) < was) shrank.push(`${file} (${kind})`);
  }
}

if (grew.length) {
  console.error('ui-check: new hand-built UI outside src/components/ui/. Use the component instead (docs/components.md):');
  console.error(grew.join('\n'));
  console.error('If a primitive is missing, build it first, in its own folder under src/components/ui/.');
  process.exit(1);
}
if (shrank.length) {
  console.log(`ui-check: passed, and ${shrank.length} old copies are gone. Run \`node scripts/ui-check.mjs --update\` to lower the baseline.`);
} else {
  console.log('ui-check: passed.');
}
