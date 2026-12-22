# Skeleton

`src/components/ui/skeleton/`. A soft placeholder in the shape of what's about to appear: the answer box before
your saved answer is read back, the equation field before its editor loads. The page doesn't jump when the real thing
arrives, and the student can already see where it will be.

```svelte
<script lang="ts">import { Skeleton } from '../ui/skeleton';</script>

<Skeleton h="96px" label="Loading your answer" />   <!-- one block -->
<Skeleton lines={3} />                              <!-- lines of text, the last one shorter -->
<Skeleton w="40%" h="14px" />                       <!-- one line of a given width -->
```

| Prop | What it does |
|---|---|
| `h` | A block's height. |
| `lines` | This many lines of text instead of one block. |
| `w` | Width (default the full width). |
| `r` | Corner radius. A block defaults to `--r-md`, a line to a pill. |
| `label` | What screen readers hear (default "Loading"). The whole skeleton is one status; the shapes are hidden. |

## How it looks

A faint `--ink` tint (8%) in the shape of what's coming, with a soft light passing over it every 1.6s. Built from
`--ink`, so it reads on every palette, glass or flat, light or dark. Under reduced motion the light doesn't move.

## When to use it

- Use it where the shape is known and the wait is short. Make it the same size as what replaces it.
- For "working on it" with no shape (marking, transcribing), use a [Spinner](spinner.md).
- Don't write "Loading…" as text in a feature. Use a Skeleton, or a Spinner next to words that say what's loading.
