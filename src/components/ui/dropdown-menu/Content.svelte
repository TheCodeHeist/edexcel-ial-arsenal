<script lang="ts">
  /* The menu itself (design-system/ui/dropdown-menu.md). It is a Popover underneath (popover.ts: the top layer, its
     place beside the button, flipping, Escape and a press outside), but it stays a small box beside its button on a
     phone too: a short list of choices is quicker to tap where it is than in a half-screen sheet.

     What it adds is a menu's keyboard: focus starts on the checked item (or the first), ArrowUp/ArrowDown move round
     the items, Home/End jump to the ends, a letter jumps to the next item starting with it, and Tab closes it. */
  import { tick, untrack, type Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { useMenu } from './context.svelte';
  import { openPopover, type PopoverAlign, type PopoverHandle, type PopoverSide } from '../popover/popover';

  let { label, side = 'bottom', align = 'start', gap = 6, anchor, onOutside, class: cls = '', children, ...rest }:
    Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'children'> & {
    /** what a screen reader announces for it */
    label: string;
    side?: PopoverSide;
    align?: PopoverAlign;
    gap?: number;
    /** what it sits beside, when that isn't a <DropdownMenu.Trigger> */
    anchor?: HTMLElement | null;
    /** a press outside is about to close it: e.preventDefault() keeps the press from reaching the page */
    onOutside?: (e: PointerEvent) => void;
    class?: string;
    children: Snippet;
  } = $props();

  const ctx = useMenu('Content');
  let el = $state<HTMLDivElement>();
  let shown = $state(false);
  let handle: PopoverHandle | null = null;

  const items = () => [...(el?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])') ?? [])];

  $effect(() => { if (ctx.open) shown = true; });

  $effect(() => {
    const open = ctx.open;
    if (!el) return;
    untrack(() => {
      if (open && !handle) {
        const at = anchor ?? ctx.anchor;
        if (!at) return;
        handle = openPopover(el!, at, { side, align, gap, onOutside, sheet: false, onDismiss: () => { ctx.open = false; } });
        void tick().then(() => {
          const all = items();
          const first = ctx.start === 'last' ? all.at(-1) : (all.find((x) => x.getAttribute('aria-checked') === 'true') ?? all[0]);
          first?.focus({ preventScroll: true });
        });
      } else if (!open && handle) {
        const h = handle;
        handle = null;
        void h.close().then(() => { if (!ctx.open) shown = false; });
      }
    });
  });

  $effect(() => () => { void handle?.close(); handle = null; });

  function keys(e: KeyboardEvent) {
    const all = items();
    if (!all.length) return;
    const i = all.indexOf(document.activeElement as HTMLElement);
    let to = -1;
    if (e.key === 'ArrowDown') to = (i + 1) % all.length;
    else if (e.key === 'ArrowUp') to = (i - 1 + all.length) % all.length;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = all.length - 1;
    else if (e.key === 'Tab') { ctx.open = false; return; }
    else if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const k = e.key.toLowerCase();
      const text = (x: HTMLElement) => (x.getAttribute('aria-label') ?? x.textContent ?? '').trim().toLowerCase();
      for (let n = 1; n <= all.length; n++) {
        const j = (i + n) % all.length;
        if (text(all[j]).startsWith(k)) { to = j; break; }
      }
    }
    if (to < 0) return;
    e.preventDefault();
    all[to].focus({ preventScroll: true });
  }
</script>

{#if shown}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div class="ui-popover ui-menu {cls}" bind:this={el} id={ctx.contentId} role="menu" aria-label={label} onkeydown={keys} {...rest}>
    {@render children()}
  </div>
{/if}
