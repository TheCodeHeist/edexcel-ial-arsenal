/* What a Command's parts share: which row is active, how many there are, and what each does when chosen. */
import { getContext, setContext } from 'svelte';

export type Choose = (e: MouseEvent | KeyboardEvent) => void;
export interface CommandCtx {
  readonly active: number;
  readonly count: number;
  listId: string;
  itemId: (i: number) => string;
  /** makes row `i` the active one (wrapping round), and scrolls it into view if `show` */
  move: (i: number, show?: boolean) => void;
  /** runs the active row */
  choose: (e: KeyboardEvent) => void;
  add: (i: number, f: Choose) => () => void;
  list?: HTMLElement;
}
const KEY = Symbol('command');
export const setCommand = (c: CommandCtx) => setContext(KEY, c);
export function useCommand(part: string): CommandCtx {
  const c = getContext<CommandCtx | undefined>(KEY);
  if (!c) throw new Error(`<Command.${part}> must be inside <Command.Root>`);
  return c;
}
