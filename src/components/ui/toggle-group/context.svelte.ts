/* What a Toggle Group's items share: the chosen value, how to choose, and which look the group has. */
import { getContext, setContext } from 'svelte';

export interface GroupContext {
  readonly value: unknown;
  readonly look: 'seg' | 'chips';
  select(v: unknown, e: MouseEvent): void;
}

const KEY = Symbol('ui-toggle-group');
export const setGroup = (ctx: GroupContext) => setContext(KEY, ctx);
export function useGroup(): GroupContext {
  const ctx = getContext<GroupContext | undefined>(KEY);
  if (!ctx) throw new Error('<ToggleGroup.Item> must be inside <ToggleGroup.Root>.');
  return ctx;
}
