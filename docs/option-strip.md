# Simulation option strips

Use `OptionStrip.svelte` for an existing row of independent choices or canvas tools that genuinely needs horizontal scrolling on New Beta phones. Don't wrap the simulation canvas, draggable inventory, data table, previewed equations, or a segmented tab control. The component does not change any existing route until a caller opts in.

```svelte
<OptionStrip label="Choose a dataset" pickerClass="dataset-options" edgeBackground="var(--panel)">
  {#each datasets as item (item.id)}
    <button type="button" class="chip" aria-pressed={item.id === current}
      onclick={() => select(item.id)}>{item.label}</button>
  {/each}
</OptionStrip>
```

Use `edgeBackground` for the **painted surface behind the entire row**, not the chip color. Omit it for `var(--bg)`; use an opaque semantic token such as `var(--panel)` for a sheet or nested panel. `pickerClass` is optional and preserves caller-specific styles. The primitive does not add the site-wide `.picker` class; pass it explicitly only when the existing row already uses it. The component labels the group and the arrow buttons; the caller owns option state and click behavior. Desktop and Classic keep caller layout and never receive chevrons.

## Verification

Start the local Astro server with `npm run dev`. On a local page with the example above and enough choices, check a 320px-wide New Beta phone viewport: only the forward arrow starts visible, either arrow can reach its true edge without obscuring the last choice, touch scrolling still works, and the edge fill matches its surface in light and dark. Enlarge the viewport or remove choices and verify the arrows disappear when there's no overflow. Check reduced motion, keyboard activation and focus, and Classic/desktop pass-through.

Optional automation: in a disposable test checkout install Playwright with `npm install --no-save --package-lock=false playwright`, then `npx playwright install chromium`. Start Astro, create a mobile Chromium context with reduced motion, navigate to the local page, and use the accessible arrow labels (e.g. `Scroll right: Choose a dataset`) and the row's `scrollLeft` to verify the same cases. Playwright is not required to build or use the component.
