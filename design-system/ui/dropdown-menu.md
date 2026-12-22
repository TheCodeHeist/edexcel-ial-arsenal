# Dropdown Menu

`src/components/ui/dropdown-menu/`. A short list of actions or choices that opens from a button: "How should Kernel
help?", the pen's shapes, the toolbar's position. It closes as soon as something is picked.

## When to use it

- A handful of choices tied to one button, where one is picked and the menu goes away.
- A ⋯ button with a few actions for one thing (Copy, Rename, Delete).
- Not for settings that stay open while the student changes several things, or a slider. That is a
  [Popover](popover.md).
- Not for a right-click menu. The site has none on purpose: students don't look for one, a phone has no right click,
  and it would hide the browser's own menu ("Open in new tab", "Copy link"). Put the actions behind a visible ⋯ button.

## Anatomy

```svelte
<script lang="ts">
  import * as DropdownMenu from '../ui/dropdown-menu';
  let open = $state(false);
</script>

<DropdownMenu.Root bind:open>
  <DropdownMenu.Trigger class="kx-re">{help.label}</DropdownMenu.Trigger>
  <DropdownMenu.Content label="How should Kernel help?" side="top">
    {#each HELP as h (h.id)}
      <DropdownMenu.RadioItem checked={h.id === current} onSelect={() => setHelp(h.id)}>
        <span><b>{h.label}</b><small>{h.about}</small></span>
      </DropdownMenu.RadioItem>
    {/each}
    <DropdownMenu.Separator />
    <DropdownMenu.Item tone="danger" onSelect={clear}>Clear the chat</DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
```

- **Trigger** is the button. It says `aria-haspopup="menu"`, and ArrowDown or ArrowUp on it opens the menu on the first
  or last item. A feature's own `onclick` runs first; `e.preventDefault()` there keeps the menu shut. When the button
  is drawn by the feature itself (InkPad's toolbar, whose buttons have its own scoped styles), leave Trigger out and
  pass `anchor={button}` to Content.
- **Content** is the menu. `label` names it for screen readers. `side` and `align` work as on a Popover, and it flips
  when there's only room on the other side. `onOutside` is the Popover's too.
- **Item** is an action. **RadioItem** is one of a set where one is chosen: it shows a tick. Both close the menu after
  `onSelect`, unless `onSelect` calls `e.preventDefault()`. `label` names an item that is only an icon.
- **Label** is a small heading over a group, **Separator** a hairline between groups.
- An item holds whatever the feature puts in it: an icon, a name, a `<span><b>Name</b><small>a line under it</small></span>`.

## How it looks

- The Popover's surface (`--overlay-*` tokens), 5px inside, rows with 10px corners.
- A row lights up softly under the pointer and the keyboard. The chosen row of a set has `--accent-soft` behind it
  and a tick in `--accent`. A `danger` row is in `--bad`.
- On a phone the rows are taller (42px), and it stays a small menu beside its button. It does not become a bottom
  sheet like a Popover: a short list is quicker to tap where it is.

## Behaviour

- Opening puts focus on the chosen item, or the first. ArrowUp and ArrowDown go round the items, Home and End jump to
  the ends, a letter jumps to the next item starting with it.
- Escape, Tab or a press outside closes it. Focus goes back to its button, unless picking an item moved it on purpose
  (Kernel puts it back in the message box).
