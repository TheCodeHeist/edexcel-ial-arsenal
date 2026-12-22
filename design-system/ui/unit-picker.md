# Unit picker (block)

`src/components/blocks/unit-picker/`. The row of unit pills at the top of the papers, topics, resources, insights,
bank and mock views, and the subject page's tools. Each pill shows the unit's badge (or its short name) and code,
and a count. It is a [Carousel](carousel.md), so a row wider than the page gets arrows.

```svelte
<UnitPicker {units} pressed={(u) => picked?.code === u.code} onpick={(u) => pick(u.code)}
  count={(u) => u.papers.length} noun={() => 'papers'} bind:rail />
```

- `pressed` decides which pills are on. One unit (the papers) or several (the bank's filter) both work.
- `count` returns `undefined` for no number. `noun` is read after the number by screen readers.
- `empty` greys out a unit with nothing in this view.
- `before` renders pills ahead of the units ("All units"); give them the class `u-pill`.
- Bind `rail` to centre the picked pill when the page opens on a unit from the address.

A `u-pill` written by hand fails the build.
