# Trace

`src/components/ui/trace/`. The steps an AI took while answering, shown just above its answer: "Opened WPH11 Jan
2019 Q3", "Set the voltage to 6 V", "Searched the question bank for 'moments'". Kernel can only change the site through
its tools, so the trace is the honest record of what it actually did, as opposed to what its words say it did.

## When to use it

- Above an AI answer, for the tool calls behind it. Today that is Kernel's chat.
- Not for a student's own progress (use a progress bar or a checklist), and not for a log of errors.

## Using it

```svelte
<script>
  import { Trace } from '../ui/trace';
</script>

<Trace steps={m.tools} live={m.live && !m.text} label="What Kernel did" />
```

| Prop | What it does |
|---|---|
| `steps` | What was done, oldest first. One short past-tense line each, written for the student. |
| `live` | Still working. The header says "Working" with a pulsing dot, and the newest step pulses. |
| `label` | What the list is: the header once it's done, and the list's name for screen readers. |

## How it looks

- A quiet pill header: a tick in `--good` (or a pulsing `--accent` dot while working), the label, the number of
  steps and a chevron. It is a button that opens and closes the list.
- Under it, a short timeline: one dot per step joined by a hairline in `--line`. The step in progress is in
  `--accent`. Mono, 11.5px, so the answer under it stays the main thing.
- New steps fade in. Under reduced motion nothing pulses or fades.

## Behaviour

- Open while working, so the student sees what's happening.
- When the answer finishes, a trace of three steps or fewer stays open. A longer one folds into its header, so
  the answer comes first. A press opens it again.
- The header is a real `<button>` with `aria-expanded` and `aria-controls`. The steps are an `<ol>`.
