# Switch

`src/components/ui/switch/`. A setting that is on or off and takes effect straight away (reduce motion, colour-blind
mode). For a choice that waits for a button, use a [Checkbox](checkbox.md).

- A 36×21 track, an ink wash when off and `--accent` when on, with a round thumb on the solid surface that springs
  across. A `<button role="switch">` with `aria-checked`: Space and Enter flip it.
- With children it is a whole row, the words first and the track at the end. That is how the settings list uses it.

```svelte
<script lang="ts">
  import { Switch, SwitchTrack } from '../ui/switch';
</script>

<Switch class="pp-row" checked={p.reducedMotion} onCheckedChange={() => flip('reducedMotion')}>
  <span class="pp-txt"><span class="nm">Reduce motion</span><span class="vn">…</span></span>
</Switch>
```

`bind:checked` works too. `SwitchTrack` (`<SwitchTrack on={on} />`) is the track on its own, for a row that is already
the control and says on or off itself (a Ctrl+K result that flips a setting); it is hidden from screen readers.

Never write `role="switch"` by hand: the build fails on a new one.
