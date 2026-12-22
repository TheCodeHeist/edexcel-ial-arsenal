# Checkbox

`src/components/ui/checkbox/`. One thing on or off, with its words beside it, that takes effect when something else
happens (a search runs, a form is sent). For a setting that takes effect straight away, use a [Switch](switch.md).

- An 18px box (20px on a phone) on the field's surface with a `--muted` edge, 3:1 against the page. Ticked, it fills
  with `--accent` and shows a tick in `--accent-ink`.
- It is a real `<input type="checkbox">` with `appearance: none`, so forms, `required`, `name`/`value` and the
  keyboard (Space) work as the browser makes them. In high-contrast mode the browser draws it.
- The words are the label: clicking them ticks the box.

```svelte
<script lang="ts">
  import { Checkbox } from '../ui/checkbox';
</script>

<Checkbox bind:checked={fSkill}>Practical skills</Checkbox>
```

In Astro, `Checkbox.astro`: `<Checkbox name="checks" value="yes" required>I wrote this myself</Checkbox>`.
Anything else (`disabled`, `name`, `onchange`, `aria-*`) goes to the input; `class` goes on the label.

Never write `type="checkbox"` by hand: the build fails on a new one.
