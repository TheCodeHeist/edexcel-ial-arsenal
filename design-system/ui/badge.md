# Badge

`src/components/ui/badge/`. A small label that says what something is: a topic, a unit, a kind of question, how often
a question has been asked, a mark, a count. It never does anything by itself, so it doesn't look like something to
press:

- squared-off corners (`--r-sm`), not a pill. Pills are buttons and toggles;
- mono type, 11.5px, a soft tint and no shadow. On the redesign the neutral badge is a hairline outline in `--muted`;
- a tone tints it from a token, with the text mixed towards the page's ink, so it reads (4.5:1) in every palette,
  light and dark.

## Using it

```svelte
<script lang="ts">
  import { Badge } from '../ui/badge';
</script>

<Badge>WPH11</Badge>
<Badge tone="warn" title="Asked 7 times">★ 7×</Badge>
<Badge href={topicUrl} title={topic.text}>{topic.short}</Badge>
<Badge onclick={() => (query = ex)}>{ex}</Badge>
<Badge size="lg" tone="good">3/3</Badge>
<Badge variant="count">{n}</Badge>
```

In an Astro page, `Badge.astro` takes the same props (it has no `onclick`). Where an element has to be made by hand
(plain TS), take the class from `badgeClass({ tone, variant, size, link, class })`.

| Prop | What it does |
|---|---|
| `tone` | `neutral` (default); `accent` (search hits, AI, things about the site); `good` (right, actions); `warn` (asked before, part marks); `bad` (wrong); `hue` (the place's `--hue`, e.g. a subject's colour: set `style="--hue: var(--ligand)"`) |
| `variant` | `soft` (default, a tint); `outline` (a rim, no fill); `count` (the round accent number on a button: "Filters 3") |
| `size` | `md` (default); `lg` for a result read at a glance (a mark on an answer: 2/3) |
| `href` | Makes it a link (a topic chip that goes to the topic). It turns accent on hover. |
| `onclick` | Makes it a `<button>` (an example query to try). Use a Button instead if it's an action. |

Anything else (`title`, `aria-*`, `data-*`, `style`) passes straight through.

## Rules

- A badge says what something is. If pressing it **does** something, it's a Button; if it switches something on or
  off, a Toggle. A link badge only goes to the thing it names.
- Keep it short: a word, a code, a number. Its meaning in full goes in `title` (it shows as the site's tooltip).
- A read-only scientific notebook label can opt in to the original filled mobile lab treatment with the
  `lab-reading` class; this is a badge, not an Option Strip or Toggle. Its text and meaning stay unchanged.
- Colour never carries meaning alone: `★ 7×`, `3/3` and `Beta` say it in words or symbols too.
- Never write `class="chip"` by hand: the build fails on a new one. The labs still write it on their own buttons and
  keep their look until they move over.
