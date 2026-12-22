# Progress

`src/components/ui/progress/`. How full something is: a thin rounded track and a fill.

```svelte
<script lang="ts">import { Progress } from '../ui/progress';</script>
<Progress value={0.42} label="Puter allowance left this month" />   <!-- a progressbar for screen readers -->
<Progress value={share} color="var(--h)" class="meter" />            <!-- decoration beside a number that says it -->
<Progress value={left} tone={left < 0.15 ? 'bad' : undefined} label="…" />
```

- `value` is 0 to 1. Width comes from the place (a class), 72px by default; height is always 7px.
- `label` makes it a `progressbar` with its value; leave it out when the number beside it already says it.
- `color` takes any CSS colour (a topic's hue); `tone` is `bad` or `good`.

Used by Kernel's allowance meter and both Insights pages (how often a point comes up, the makeup bars).
