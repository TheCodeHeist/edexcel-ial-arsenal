# Input, Textarea and Native Select

`src/components/ui/input/`, `ui/textarea/`, `ui/native-select/`. The site's fields: one line to type in, several lines,
and a list to pick from. They share one look, so a form reads as one thing:

- a pill on `--solid` (the card surface on the redesign) with a `--rim` hairline, 13.5px text;
- the rim turns `--accent` with a soft ring while it has the focus, and `--bad` when `aria-invalid` is set;
- a textarea is the same with `--r-md` corners, and grows by dragging its corner;
- a select is the browser's own `<select>` with our chevron. It's the only select on purpose: on a phone it opens the
  phone's own picker, which no custom list beats;
- on a touch screen the text is at least 16px, so iOS doesn't zoom the page when a field is tapped.

## Using them

```svelte
<script lang="ts">
  import { Input } from '../ui/input';
  import { Textarea } from '../ui/textarea';
  import { NativeSelect } from '../ui/native-select';
</script>

<label class="kx-field"><span>Next exams</span>
  <NativeSelect bind:value={exam}><option value="">Not set</option>{#each exams as x}<option>{x}</option>{/each}</NativeSelect></label>
<Input type="password" bind:value={key} placeholder="Paste your key" aria-label="Gemini API key" />
<Input size="sm" mono class="numin" inputmode="numeric" placeholder="min" bind:value={min} aria-label="Fewest marks" />
<Textarea mono class="query" rows={2} aria-invalid={!!error} bind:value={query} aria-label="Query" />
```

In an Astro page: `Input.astro`, `Textarea.astro` (starting text in the slot) and `NativeSelect.astro` (options in the
slot), used the same way.

| Prop | What it does |
|---|---|
| `size` | `sm` for a tight row (the bank's mark boxes, the tables' n, p, x), `md` (default), `lg` for a form filled in with a finger (the contribution form: the control height) |
| `mono` | Monospaced, for numbers, codes and queries |
| `class` | A feature's class for the field's width or place (on a NativeSelect it goes on the wrapper, which is what takes the width) |
| `bind:value`, `bind:ref` | The value, and the element |
| anything else | `type`, `placeholder`, `inputmode`, `rows`, `maxlength`, `required`, `disabled`, `readonly`, `aria-*`, `on*`… pass straight through. Number attributes take numbers: `rows={2}`. |

Where a component can't be used (an element that needs a `use:` action, HTML built in TypeScript), take the class from
`fieldClass({ size, mono, class })` in `ui/input`.

Never write a bare `<input>`, `<textarea>` or `<select>` without it: the build fails on a new one. Left as they are on
purpose: Kernel's message box and the box for editing a sent message (the composer), and the labs. A field with an
icon, text or buttons inside it (a search box, the mock's mark stepper) is an Input Group: [input-group.md](input-group.md).

## Labels and errors

- A field always has a name for screen readers: a `<label>` around it, or `aria-label`.
- An error: set `aria-invalid` on the field and say what's wrong in words beside it, in `--bad`.
