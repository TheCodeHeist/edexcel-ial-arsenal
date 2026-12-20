/* The state a Popover's parts share: whether it's open, and the button it belongs to (Trigger registers itself, so
   Content knows where to sit and where focus goes back to). */
import { getContext, setContext } from 'svelte';

export interface PopoverContext {
  open: boolean;
  anchor: HTMLElement | null;
  readonly contentId: string;
}

const KEY = Symbol('ui-popover');

export function setPopover(ctx: PopoverContext) {
  setContext(KEY, ctx);
}

export function usePopover(part: string): PopoverContext {
  const ctx = getContext<PopoverContext | undefined>(KEY);
  if (!ctx) throw new Error(`<Popover.${part}> must be inside <Popover.Root>.`);
  return ctx;
}
