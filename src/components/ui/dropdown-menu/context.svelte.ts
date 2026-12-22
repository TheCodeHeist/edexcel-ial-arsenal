/* The state a Dropdown Menu's parts share: whether it's open, the button it belongs to, and which item gets focus
   when it opens (the first or the last, from the arrow key that opened it). */
import { getContext, setContext } from 'svelte';

export interface MenuContext {
  open: boolean;
  anchor: HTMLElement | null;
  /** where focus starts when it opens: the checked item, else the first; 'last' after ArrowUp on the button */
  start: 'first' | 'last';
  readonly contentId: string;
}

const KEY = Symbol('ui-dropdown-menu');

export function setMenu(ctx: MenuContext) {
  setContext(KEY, ctx);
}

export function useMenu(part: string): MenuContext {
  const ctx = getContext<MenuContext | undefined>(KEY);
  if (!ctx) throw new Error(`<DropdownMenu.${part}> must be inside <DropdownMenu.Root>.`);
  return ctx;
}
