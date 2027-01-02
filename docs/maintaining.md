# Maintaining

For the maintainers and the agents they run. [AGENTS.md](../AGENTS.md) has the hard rules,
[CONTRIBUTING.md](../CONTRIBUTING.md) the contribution flow, [pipeline/README.md](../pipeline/README.md) the
past-paper pipeline step by step. This page is how we work together and what the other docs don't say.

## Maintainers

| GitHub | Role |
|---|---|
| [TheCodeHeist](https://github.com/TheCodeHeist) | Owner. Repo settings, Vercel, the data repo, PaperLords scraping, AI quota for bulk jobs |
| [arsendiac](https://github.com/arsendiac) | Co-maintainer. Code, reviews, issues, approving community suggestions |

Both can merge PRs. Neither pushes straight to `main`: the branch rules block it for collaborators, and the owner
uses PRs too for anything bigger than a typo.

## Working together without stepping on each other

1. **Claim before you start.** Every piece of work has an issue. Assign yourself, or open a draft PR early, so two
   people (or two agents) don't build the same thing. No issue yet? Open one: two lines is enough.
2. **One branch per piece of work, one checkout per agent.** Never run two agents in the same folder: they overwrite
   each other's files and commit each other's half-done work. Use a git worktree:
   `git worktree add ../arsenal-<topic> -b <topic> origin/main`.
3. **Leave a trail in the issue, not in your agent's memory.** When a session ends, comment what's done, what's
   left and any decision made. Your agent's private memory dies with your laptop; the issue doesn't.
4. **Update [STATUS.md](STATUS.md) and [decisions.md](decisions.md)** in the same PR when the state changes or you
   decide something a newcomer would trip over.
5. **Review each other's PRs** when either of you touches `registry/`, `pipeline/` or `.github/`. These are
   listed in [CODEOWNERS](../.github/CODEOWNERS). Small UI fixes can be self-merged after a green build.
6. **Say where an agent helped** in every PR (the template asks), and what you checked yourself.

## Owner-only jobs

These need accounts or permissions only the owner has. Ask in an issue instead of working around them.

- Running the PaperLords scraper and downloader (`./get-papers.sh`). Agents must never fetch from PaperLords.
- Pushing crops to the data repo (`publish.py`). A co-maintainer can cut and check papers locally, then hand over.
- Registering for browser origin trials ([WebMCP](#webmcp-origin-trial)).
- Vercel settings, repo settings, secrets, Actions permissions, labels, the project board.
- Starting bulk AI jobs that spend the owner's quota (MCQ explanation scale-up, big reading rounds).
- Closing #1 and #8.
- The suggestion gateway: its Cloudflare account, secrets and deploys ([gateway/README.md](../gateway/README.md)).
- Course Studio's Cloudflare Pages project (`arsenal-studio`, https://arsenal-studio.pages.dev, deploys from `main`): build command `pnpm run build:builder`, output folder `dist-builder`, Node
  as for the site. Its address must be in the gateway's allowed origins and in Turnstile's hostnames, or Send fails.

## Reviewing a PR

- `pnpm run build` passes (svelte-check **warnings** fail the Vercel deploy). Vercel posts a preview link.
- Light and dark mode, a couple of palettes, a phone width. Eco / Reduced Motion stops animations.
- Anything students revise from is right: MCQ keys from Pearson's mark scheme, spec point ids that exist, Edexcel
  spellings. If you can't check it, don't merge it.
- No hand edits to `registry/<s>/papers/*.json`; corrections go through the human layers.
- No new dependency without a reason in the PR, and `pnpm-lock.yaml` updated in the same change.

## Routines

### A new exam series

[pipeline/README.md → A new series](../pipeline/README.md#a-new-series) has the seven steps. After the tag audit,
also run the repeat audit (`repeat_audit.py todo <unit>` → `record`, then `verify-todo` → `verify-record`), then
the MCQ explanations for the new papers (see below; the owner made them part of intake on 2026-12-28, once every
existing paper had them). Maths 'A' papers need their Answer Book regions added to
`registry/maths/answer-book.json` by hand.

### New exam dates

The home page's exam tracker reads `src/data/examDates.ts`, and nothing else needs touching. Look at
[Pearson's timetables](https://qualifications.pearson.com/en/support/support-topics/exams/exam-timetables.html) about
three times a year, after each session.

1. Use a **Final** timetable only, never a provisional one.
2. Copy a session's block in the file, change the year, links and dates, and keep one line per paper, in date order, only
   for units the site covers. The comment at the top of the file explains each part.
3. Compare every line with the PDF, then set `checked` to today. The build stops on a wrong weekday, an unknown paper code or a
   paper listed twice, but it can't tell a wrong date that happens to have the right weekday.
4. Add `results` once Pearson lists it under
   [key dates for results](https://qualifications.pearson.com/en/support/support-topics/results-certification/key-dates-for-results.html).

`node scripts/test-exam-dates.mjs` checks the countdown itself. It names a few 2027 dates, so update it if those change.
An old session can be deleted once its results are out.

### After a segmenter change

Run `survey.py` (or `maths/survey.py`) per unit and `recut.py` to see every question that moves, and look at each
one before writing. Broad regex changes have broken 100+ rows before. `segment.py` exits 0 even when it refuses to
write, so look for its `registry:` line.

### Human review verdicts

Commit a person's review verdicts on their own, as theirs, before your fixes. A flag means "please fix this", not
"hide this forever"; once the fix is in and the question is re-read clean, the flag can be cleared.

### MCQ explanations

Pilot files (one per subject; `draft` will not overwrite one without `--force`): `registry/physics/mcq-why/WPH11_2023_06.json`,
`registry/chemistry/mcq-why/WCH11_2023_06.json`, `registry/biology/mcq-why/WBI11_2023_06.json`.
Every Physics, Chemistry and Biology MCQ with a mark-scheme key has one, so this is now an intake step for each new series (`intake.py status` lists what's owed). It ran unit by unit through `pipeline/mcq_why.py`
(order: **Physics** `WPH11`, `WPH12`, `WPH14`, `WPH15` done; **Chemistry** `WCH11`, `WCH12`, `WCH14`, `WCH15` done; now **Biology**
`WBI11`, `WBI12`, `WBI14` and `WBI15` all done; every paper is drafted, blind-checked and reviewed against its images before commit. WBI11 went one paper at a time; for WBI12 onwards the owner allowed drafting and checking in parallel batches (`briefs <stage> <unit> --papers 3`)):

1. Check progress: `python3 pipeline/mcq_why.py status [unit]`.
2. Pass 1 (drafting, newest series first): `python3 pipeline/mcq_why.py briefs draft <unit> [--papers N]`.
   Agents run `show <paper_id>`, inspect every full-resolution PNG crop (options are often diagrams), and pipe
   JSON to `draft <paper_id>`, writing `status: "draft"`.
3. Pass 2 (blind verification): `python3 pipeline/mcq_why.py briefs verify <unit> [--papers N]`.
   A second agent runs `verify-show <paper_id>` (question crops only — no mark scheme, key, or draft), records
   independent picks via `verify-solve <paper_id>`, then re-runs `verify-show` to audit the draft against the
   mark scheme and record `ok`, `fix`, or `flag` via `verify-record <paper_id>`. Clean papers promote to
   `status: "checked"`; papers with an open `concern` stay `status: "draft"` (kept off the live site).
4. Validate everything: `python3 pipeline/mcq_why.py check [unit]` (checks keys, distractor completeness,
   sentence length, Edexcel UK spelling, no examiner jargon, and inline KaTeX `$...$` via
   `scripts/check-mcq-why-katex.mjs`).
5. Human review: `pipeline/review.py` → `/mcq-why` tab shows flagged items (with live KaTeX preview, QP/MS crops,
   and blind solve notes) to confirm, edit, or flag.
   Read the Pass-2 fixes before committing a unit, above all those about diagrams, workings or names. Checkers sometimes invent a working for a distractor, misread
   a grid scale, or name a structure wrongly; compare against the review crops and correct by hand.
6. Site behaviour: `mcqWhy()` shows only `checked`, `pilot`, or `community` files, hides any part with an open
   `concern` or key mismatch, and mock papers lazily fetch `/papers/<subject>/mcq-why/<unit>.json` when Solve
   mode is on.

### Security

`SECURITY.md` says how to report a problem privately (GitHub's private vulnerability reporting). Reports, CodeQL
alerts and Dependabot alerts all appear under the repository's **Security** tab; a private report comes first,
before any other work. Dependabot opens security-fix PRs as soon as a fix is out, and grouped routine updates
monthly (`.github/dependabot.yml`). Check those PRs' Vercel preview before merging: a package update can break a
lab without failing the build.

When a Dependabot run fails with `security_update_not_possible`, another package is holding the unsafe version back.
The fix is an override in a `pnpm-workspace.yaml` beside that `package.json` (see `gateway/pnpm-workspace.yaml`), not
in `package.json` itself, because newer pnpm versions, Dependabot's included, don't read overrides there. Each one says
which package it is waiting for. Take it out when that package catches up.

### WebMCP origin trial

Until Chrome and Edge turn WebMCP on for everyone, a visitor's browser offers our tools to its AI only if the visitor
switched the flag on, or the site sends a trial token. A token belongs to one address and runs out, so renew it.

1. Register `https://ial-arsenal.thecodeheist.is-a.dev` for "WebMCP" at
   [Chrome's origin trials](https://developer.chrome.com/origintrials/#/register_trial/4163014905550602241). Edge has its own trial and token.
2. Add the token to the headers in `vercel.json`: `{ "key": "Origin-Trial", "value": "<token>" }`. It is public, not a
   secret. Several tokens go in one value, separated by commas.

To check a page, open it in a browser with the API on and run this in the console:
`(await document.modelContext.getTools()).map((t) => t.name)`.

## Gotchas

- In zsh, `$VAR` isn't word-split: use `${=VAR}`.
- A registry file's `check` can be stale; re-run `reviews.apply` before committing.
- `ai_read.py show` stitches from the data repo checkout, so run `publish.py --no-push` before viewing re-cut crops.
- Vite's dev server refuses a symlinked `node_modules` in a worktree: run `pnpm install` there.
- Testing page transitions: Playwright launches Chrome with `PaintHolding` disabled, so its browsers never run the
  new page's side of a cross-document transition. Launch Chrome yourself and attach over CDP. Any attached DevTools
  blocks prerendering (`PrerenderingDisabledByDevTools`), and a CDP screencast suppresses the transition. Serve
  `dist/` with a plain static server: `astro preview` breaks these transitions too.
  "A transition ran" (`pagereveal`'s `viewTransition`) is not the same as "it looked right": record the window
  (ffmpeg `x11grab`) and step through the frames. To keep prerendering on, drive a Chrome that has no DevTools
  attached with real X input (XTest), on a separate X display so the test doesn't fight your own mouse.
- Scripts on the redesign's hub views run once per tab, not once per page: the soft navigation
  (`src/lib/softnav.ts`) swaps pages without reloading. A `<script>` that works on the page's elements must wrap that
  work in `onPage(import.meta.url, (signal) => { … })`, pass `{ signal }` to listeners on `window` or `document`, and
  disconnect observers when `signal` aborts. Otherwise it only runs on the first page, or its listeners pile up. A
  page whose script can't do that passes `hardNav` to `Shell` and loads normally.
- Added pages (a new series, a course)? Run `node scripts/address-check.mjs --add` after a build and commit
  `scripts/addresses.json`, so their addresses are protected too. Never delete a line to make the check pass: keep the
  page, or redirect it in `vercel.json`.
- **The phone lab tests** (`scripts/test-mobile-*`, `test-persistent-*`, `test-phone-*` and friends) aren't in the build or CI:
  run them when you touch a lab or the drawer. After `pnpm run build`, `node scripts/lab-tests.mjs` runs them all (about five
  minutes), and `node scripts/lab-tests.mjs drawer atoms` only those with one of those words in the name. It starts the
  servers and gives each test the address it wants. Set `PLAYWRIGHT_MODULE` and `CHROMIUM_EXECUTABLE` if Playwright is
  installed elsewhere. All of them passed on 2026-12-30, so a failure is news: when a change to the design makes a test
  wrong, change the test in the same PR. In a new test, pause before lifting a dragged finger: after a flick, Chromium
  ignores taps for about half a second on any page. And tap well clear of a button you don't mean: Chromium moves a
  finger's tap to a button a few pixels away.
- A lab that behaves differently on a phone asks `watchNextPhone` or `isNextPhone`.
- Never use the class name `.wrap` inside a lab; it's the page wrapper. Scope generic class names under the tab's root.
